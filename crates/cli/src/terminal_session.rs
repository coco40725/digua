use std::io::{ErrorKind, Read};
use std::path::PathBuf;
use std::sync::mpsc;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use crate::scrollback::Scrollback;
use crate::terminal_attachment::TerminalAttachment;
use crate::terminal_command::TerminalCommand;
use crate::terminal_event::TerminalEvent;
use crate::terminal_exit::TerminalExit;
use crate::terminal_preset::TerminalPreset;
use crate::terminal_process::{
    ProcessChild, ProcessOutput, TerminalProcess, wait_child, write_input,
};

const READ_CHUNK_BYTES: usize = 8192;
const SCROLLBACK_BYTES: usize = 256 * 1024;
const INITIAL_ROWS: u16 = 24;
const INITIAL_COLUMNS: u16 = 80;

type DirectoryLocator = dyn Fn() -> PathBuf + Send + Sync;
type CommandResolver = dyn Fn(&str) -> Result<TerminalCommand, String> + Send + Sync;

/// 終端機面板背後的 PTY 工作階段：有預設指令時在接上後啟動，否則等使用者選好 agent 或 shell 再啟動。
pub struct TerminalSession {
    presets: Vec<TerminalPreset>,
    resolve_command: Box<CommandResolver>,
    locate_directory: Box<DirectoryLocator>,
    shared_state: Arc<Mutex<SessionState>>,
}

struct SessionState {
    command: Option<TerminalCommand>,
    process: Option<TerminalProcess>,
    generation: u64,
    directory: Option<PathBuf>,
    exit: Option<TerminalExit>,
    child_exit: Option<TerminalExit>,
    output_closed: bool,
    scrollback: Scrollback,
    listeners: Vec<mpsc::Sender<TerminalEvent>>,
    size: (u16, u16),
}

impl TerminalSession {
    pub fn new(
        initial_command: Option<TerminalCommand>,
        presets: Vec<TerminalPreset>,
        resolve_command: Box<CommandResolver>,
        locate_directory: Box<DirectoryLocator>,
    ) -> Self {
        let session_state = SessionState {
            command: initial_command,
            process: None,
            generation: 0,
            directory: None,
            exit: None,
            child_exit: None,
            output_closed: false,
            scrollback: Scrollback::new(SCROLLBACK_BYTES),
            listeners: Vec::new(),
            size: (INITIAL_ROWS, INITIAL_COLUMNS),
        };

        Self {
            presets,
            resolve_command,
            locate_directory,
            shared_state: Arc::new(Mutex::new(session_state)),
        }
    }

    pub fn attach(&self) -> TerminalAttachment {
        self.refresh_directory();

        let mut state = lock_session(&self.shared_state);

        if state.process.is_none()
            && state.exit.is_none()
            && let Some(command) = state.command.clone()
        {
            self.start_process(&mut state, &command);
        }

        let (sender, events) = mpsc::channel();
        let command = state
            .command
            .as_ref()
            .map_or_else(String::new, TerminalCommand::describe);

        state.listeners.push(sender);

        TerminalAttachment {
            events,
            replay: state.scrollback.to_bytes(),
            command,
            directory: state.directory.clone(),
            exit: state.exit.clone(),
            presets: self.presets.clone(),
        }
    }

    pub fn start(&self, command_line: &str) -> Result<(), String> {
        let command = (self.resolve_command)(command_line)?;

        stop_process(&self.shared_state);

        let mut state = lock_session(&self.shared_state);

        state.command = Some(command.clone());
        self.start_process(&mut state, &command);

        Ok(())
    }

    pub fn write_input(&self, input: &[u8]) -> Result<(), String> {
        let running = lock_session(&self.shared_state)
            .process
            .as_ref()
            .map(TerminalProcess::input);

        running.map_or(Ok(()), |process_input| write_input(&process_input, input))
    }

    pub fn resize(&self, rows: u16, columns: u16) -> Result<(), String> {
        let mut state = lock_session(&self.shared_state);

        state.size = (rows, columns);

        state
            .process
            .as_ref()
            .map_or(Ok(()), |process| process.resize(rows, columns))
    }

    pub fn refresh_directory(&self) {
        let target = (self.locate_directory)();
        let needs_switch = lock_session(&self.shared_state)
            .directory
            .as_ref()
            .is_some_and(|dir| dir != &target);

        if !needs_switch {
            return;
        }

        stop_process(&self.shared_state);

        let mut state = lock_session(&self.shared_state);

        if let Some(command) = state.command.clone() {
            self.start_process(&mut state, &command);
        } else {
            state.directory = Some(target);
        }
    }

    pub fn restart(&self) -> Result<(), String> {
        stop_process(&self.shared_state);

        let mut state = lock_session(&self.shared_state);
        let command = state
            .command
            .clone()
            .ok_or_else(|| "choose an agent or shell before restarting".to_owned())?;

        if state.process.is_none() {
            self.start_process(&mut state, &command);
        }

        Ok(())
    }

    fn start_process(&self, state: &mut SessionState, command: &TerminalCommand) {
        let directory = (self.locate_directory)();

        state.generation += 1;
        state.scrollback.clear();
        state.exit = None;
        state.child_exit = None;
        state.output_closed = false;
        state.directory = Some(directory.clone());
        broadcast(
            state,
            &TerminalEvent::Started {
                command: command.describe(),
                directory: directory.clone(),
            },
        );

        let started = TerminalProcess::spawn(command, &directory, state.size).and_then(
            |(process, output, child)| {
                state.process = Some(process);

                spawn_watchers((output, child), &self.shared_state, state.generation)
            },
        );

        if let Err(message) = started {
            record_exit(state, TerminalExit::create_failure(message));
        }
    }
}

impl Drop for TerminalSession {
    fn drop(&mut self) {
        stop_process(&self.shared_state);
    }
}

fn lock_session(shared_state: &Mutex<SessionState>) -> MutexGuard<'_, SessionState> {
    shared_state.lock().unwrap_or_else(PoisonError::into_inner)
}

fn stop_process(shared_state: &Mutex<SessionState>) {
    let previous = {
        let mut state = lock_session(shared_state);

        state.generation += 1;

        state.process.take()
    };

    if let Some(process) = previous {
        process.stop();
    }
}

fn spawn_watchers(
    (output, child): (ProcessOutput, ProcessChild),
    shared_state: &Arc<Mutex<SessionState>>,
    generation: u64,
) -> Result<(), String> {
    let output_state = Arc::clone(shared_state);
    let child_state = Arc::clone(shared_state);
    let describe_failure =
        |error: std::io::Error| format!("the terminal output could not be read: {error}");

    std::thread::Builder::new()
        .name("digua-terminal-output".to_owned())
        .spawn(move || forward_output(output, &output_state, generation))
        .map_err(describe_failure)?;

    std::thread::Builder::new()
        .name("digua-terminal-wait".to_owned())
        .spawn(move || record_child_exit(child, &child_state, generation))
        .map(|_| ())
        .map_err(describe_failure)
}

fn forward_output(mut output: ProcessOutput, shared_state: &Mutex<SessionState>, generation: u64) {
    let mut chunk = vec![0; READ_CHUNK_BYTES];

    loop {
        match output.read(&mut chunk) {
            Ok(0) => break,
            Ok(read_bytes) => publish_output(shared_state, generation, &chunk[..read_bytes]),
            Err(error) if error.kind() == ErrorKind::Interrupted => {}
            Err(_) => break,
        }
    }

    let mut state = lock_session(shared_state);

    if state.generation == generation {
        state.output_closed = true;
        record_finished_exit(&mut state);
    }
}

fn record_child_exit(child: ProcessChild, shared_state: &Mutex<SessionState>, generation: u64) {
    let exit = wait_child(child);
    let mut state = lock_session(shared_state);

    if state.generation != generation {
        return;
    }

    state.child_exit = Some(exit);

    let console = state
        .process
        .as_mut()
        .and_then(TerminalProcess::close_console);

    record_finished_exit(&mut state);
    drop(state);
    drop(console);
}

fn publish_output(shared_state: &Mutex<SessionState>, generation: u64, output: &[u8]) {
    let mut state = lock_session(shared_state);

    if state.generation != generation {
        return;
    }

    state.scrollback.push(output);
    broadcast(&mut state, &TerminalEvent::Output(output.to_vec()));
}

fn record_finished_exit(state: &mut SessionState) {
    if !state.output_closed {
        return;
    }

    if let Some(exit) = state.child_exit.take() {
        state.process = None;
        record_exit(state, exit);
    }
}

fn record_exit(state: &mut SessionState, exit: TerminalExit) {
    state.exit = Some(exit.clone());
    broadcast(state, &TerminalEvent::Exited(exit));
}

fn broadcast(state: &mut SessionState, event: &TerminalEvent) {
    state
        .listeners
        .retain(|listener| listener.send(event.clone()).is_ok());
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::*;

    const WAIT_LIMIT: Duration = Duration::from_secs(10);
    #[cfg(windows)]
    const CURSOR_POSITION_QUESTION: &str = "\x1b[6n";
    #[cfg(windows)]
    const CURSOR_POSITION_ANSWER: &[u8] = b"\x1b[1;1R";

    fn create_session(program: &str, arguments: &[&str]) -> TerminalSession {
        let arguments = arguments
            .iter()
            .map(|argument| (*argument).to_owned())
            .collect();
        let command = TerminalCommand {
            program: program.to_owned(),
            arguments,
            environment: Vec::new(),
        };

        build_test_session(Some(command), Box::new(std::env::temp_dir))
    }

    fn build_test_session(
        initial: Option<TerminalCommand>,
        locate_directory: Box<DirectoryLocator>,
    ) -> TerminalSession {
        let resolve = Box::new(|line: &str| TerminalCommand::build_runtime(line, None, &[], &[]));

        TerminalSession::new(initial, Vec::new(), resolve, locate_directory)
    }

    fn collect_until(
        attachment: &TerminalAttachment,
        is_done: impl Fn(&[TerminalEvent]) -> bool,
    ) -> Vec<TerminalEvent> {
        let deadline = Instant::now() + WAIT_LIMIT;
        let mut received = Vec::new();

        while !is_done(&received) && Instant::now() < deadline {
            let next_event = attachment.events.recv_timeout(Duration::from_millis(50));

            received.extend(next_event.ok());
        }

        received
    }

    fn has_exited(events: &[TerminalEvent]) -> bool {
        events
            .iter()
            .any(|event| matches!(event, TerminalEvent::Exited(_)))
    }

    #[cfg(windows)]
    fn is_asking_cursor_position(events: &[TerminalEvent]) -> bool {
        collect_output(events).contains(CURSOR_POSITION_QUESTION) || has_exited(events)
    }

    fn collect_output(events: &[TerminalEvent]) -> String {
        events
            .iter()
            .filter_map(|event| match event {
                TerminalEvent::Output(bytes) => Some(String::from_utf8_lossy(bytes).into_owned()),
                _ => None,
            })
            .collect()
    }

    #[test]
    #[cfg(unix)]
    fn output_reaches_the_listener_and_the_exit_code_follows() {
        let session = create_session("sh", &["-c", "printf hi; exit 3"]);
        let attachment = session.attach();
        let events = collect_until(&attachment, has_exited);

        assert!(collect_output(&events).contains("hi"));
        assert_eq!(
            events.last(),
            Some(&TerminalEvent::Exited(TerminalExit {
                code: Some(3),
                signal: None,
                failure: None
            }))
        );
    }

    #[test]
    #[cfg(unix)]
    fn a_second_attachment_replays_the_output_and_shares_the_process() {
        let session = create_session("cat", &[]);
        let first = session.attach();

        session.write_input(b"echo-me\n").unwrap();
        collect_until(&first, |events| {
            collect_output(events).matches("echo-me").count() >= 2
        });

        let second = session.attach();

        assert!(String::from_utf8_lossy(&second.replay).contains("echo-me"));
        assert_eq!(second.exit, None);
    }

    #[test]
    #[cfg(unix)]
    fn restarting_clears_the_replay_and_runs_the_command_again() {
        let session = create_session("cat", &[]);
        let attachment = session.attach();

        session.write_input(b"before\n").unwrap();
        collect_until(&attachment, |events| {
            collect_output(events).contains("before")
        });
        session.restart().unwrap();

        let events = collect_until(&attachment, |events| {
            events
                .iter()
                .any(|event| matches!(event, TerminalEvent::Started { .. }))
        });

        assert!(!has_exited(&events));
        assert_eq!(session.attach().replay, Vec::<u8>::new());
    }

    #[test]
    fn a_command_that_cannot_start_reports_why() {
        let session = create_session("/no/such/program", &[]);
        let attachment = session.attach();

        let failure = attachment.exit.and_then(|exit| exit.failure);

        assert!(failure.is_some_and(|message| message.contains("/no/such/program")));
    }

    #[test]
    #[cfg(unix)]
    fn the_size_set_before_the_start_is_what_the_program_sees() {
        let session = create_session("sh", &["-c", "stty size"]);

        session.resize(33, 101).unwrap();

        let attachment = session.attach();
        let events = collect_until(&attachment, has_exited);

        assert!(collect_output(&events).contains("33 101"));
    }

    #[test]
    #[cfg(unix)]
    fn a_waiting_session_starts_only_after_the_user_picks_a_command() {
        let session = build_test_session(None, Box::new(std::env::temp_dir));
        let attachment = session.attach();

        assert_eq!(
            (attachment.command.as_str(), attachment.exit.as_ref()),
            ("", None)
        );
        assert!(session.restart().is_err());
        session.start("sh -c echo_ready").unwrap();

        let events = collect_until(&attachment, has_exited);
        let started = events.iter().any(|event| {
            matches!(event, TerminalEvent::Started { command, .. } if command == "sh -c echo_ready")
        });

        assert!(started);
    }

    #[test]
    #[cfg(unix)]
    fn switching_directory_restarts_the_running_process_in_the_new_folder() {
        let first_dir = tempfile::tempdir().unwrap();
        let second_dir = tempfile::tempdir().unwrap();
        let current = Arc::new(Mutex::new(first_dir.path().to_path_buf()));
        let reader = Arc::clone(&current);
        let command = TerminalCommand {
            program: "sh".to_owned(),
            arguments: vec!["-c".to_owned(), "pwd".to_owned()],
            environment: Vec::new(),
        };
        let session = build_test_session(
            Some(command),
            Box::new(move || reader.lock().unwrap().clone()),
        );
        let first = session.attach();

        collect_until(&first, has_exited);
        *current.lock().unwrap() = second_dir.path().to_path_buf();

        let second = session.attach();
        let events = collect_until(&second, has_exited);

        assert_eq!(second.directory, Some(second_dir.path().to_path_buf()));
        assert!(collect_output(&events).contains(&second_dir.path().display().to_string()));
    }

    #[test]
    #[cfg(windows)]
    fn windows_output_reaches_the_listener_and_the_exit_code_follows() {
        let session = create_session("cmd.exe", &["/d", "/c", "echo hi& exit /b 3"]);
        let attachment = session.attach();
        let mut events = collect_until(&attachment, is_asking_cursor_position);

        if !has_exited(&events) {
            session.write_input(CURSOR_POSITION_ANSWER).unwrap();
            events.extend(collect_until(&attachment, has_exited));
        }

        assert!(collect_output(&events).contains("hi"));
        assert_eq!(
            events.last(),
            Some(&TerminalEvent::Exited(TerminalExit {
                code: Some(3),
                signal: None,
                failure: None
            }))
        );
    }
}
