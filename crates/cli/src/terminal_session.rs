use std::io::{ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::process::Child;
use std::sync::mpsc;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use pty_process::Size;
use pty_process::blocking::{Command, Pty};
use rustix::process::{Pid, Signal, kill_process_group};

use crate::scrollback::Scrollback;
use crate::terminal_attachment::TerminalAttachment;
use crate::terminal_command::TerminalCommand;
use crate::terminal_event::TerminalEvent;
use crate::terminal_exit::TerminalExit;

const READ_CHUNK_BYTES: usize = 8192;
const SCROLLBACK_BYTES: usize = 256 * 1024;
const INITIAL_ROWS: u16 = 24;
const INITIAL_COLUMNS: u16 = 80;
const TERMINAL_TYPE: &str = "xterm-256color";

type DirectoryLocator = dyn Fn() -> PathBuf + Send + Sync;

/// 終端機面板背後的 PTY 工作階段：第一個畫面接上時啟動程式，畫面重新整理也接回同一個。
pub struct TerminalSession {
    command: TerminalCommand,
    locate_directory: Box<DirectoryLocator>,
    shared_state: Arc<Mutex<SessionState>>,
}

struct SessionState {
    process: Option<RunningProcess>,
    generation: u64,
    directory: Option<PathBuf>,
    exit: Option<TerminalExit>,
    scrollback: Scrollback,
    listeners: Vec<mpsc::Sender<TerminalEvent>>,
    size: (u16, u16),
}

struct RunningProcess {
    pty: Arc<Pty>,
    child: Child,
}

impl TerminalSession {
    pub fn new(command: TerminalCommand, locate_directory: Box<DirectoryLocator>) -> Self {
        let session_state = SessionState {
            process: None,
            generation: 0,
            directory: None,
            exit: None,
            scrollback: Scrollback::new(SCROLLBACK_BYTES),
            listeners: Vec::new(),
            size: (INITIAL_ROWS, INITIAL_COLUMNS),
        };

        Self {
            command,
            locate_directory,
            shared_state: Arc::new(Mutex::new(session_state)),
        }
    }

    pub fn attach(&self) -> TerminalAttachment {
        let mut state = lock_session(&self.shared_state);

        if state.process.is_none() && state.exit.is_none() {
            self.start_process(&mut state);
        }

        let (sender, events) = mpsc::channel();

        state.listeners.push(sender);

        TerminalAttachment {
            events,
            replay: state.scrollback.to_bytes(),
            command: self.command.describe(),
            directory: state.directory.clone(),
            exit: state.exit.clone(),
        }
    }

    pub fn write_input(&self, input: &[u8]) -> Result<(), String> {
        let running_pty = lock_session(&self.shared_state)
            .process
            .as_ref()
            .map(|process| Arc::clone(&process.pty));

        let Some(pty) = running_pty else {
            return Ok(());
        };

        let mut writer = pty.as_ref();

        writer
            .write_all(input)
            .map_err(|error| format!("the terminal input could not be written: {error}"))
    }

    pub fn resize(&self, rows: u16, columns: u16) -> Result<(), String> {
        let mut state = lock_session(&self.shared_state);

        state.size = (rows, columns);

        let Some(process) = state.process.as_ref() else {
            return Ok(());
        };

        process
            .pty
            .resize(Size::new(rows, columns))
            .map_err(|error| format!("the terminal could not be resized: {error}"))
    }

    pub fn restart(&self) {
        let mut state = lock_session(&self.shared_state);

        if let Some(process) = state.process.take() {
            stop_process(process);
        }

        self.start_process(&mut state);
    }

    fn start_process(&self, state: &mut SessionState) {
        let directory = (self.locate_directory)();

        state.generation += 1;
        state.scrollback.clear();
        state.exit = None;
        state.directory = Some(directory.clone());
        broadcast(
            state,
            &TerminalEvent::Started {
                command: self.command.describe(),
                directory: directory.clone(),
            },
        );

        let started = spawn_process(&self.command, &directory, state.size).and_then(|process| {
            let pty = Arc::clone(&process.pty);

            state.process = Some(process);

            spawn_reader(pty, Arc::clone(&self.shared_state), state.generation)
        });

        if let Err(message) = started {
            record_exit(state, TerminalExit::create_failure(message));
        }
    }
}

impl Drop for TerminalSession {
    fn drop(&mut self) {
        if let Some(process) = lock_session(&self.shared_state).process.take() {
            stop_process(process);
        }
    }
}

fn lock_session(shared_state: &Mutex<SessionState>) -> MutexGuard<'_, SessionState> {
    shared_state.lock().unwrap_or_else(PoisonError::into_inner)
}

fn spawn_process(
    command: &TerminalCommand,
    directory: &Path,
    (rows, columns): (u16, u16),
) -> Result<RunningProcess, String> {
    let describe_failure = |error: pty_process::Error| {
        format!(
            "{} could not start in {}: {error}",
            command.describe(),
            directory.display()
        )
    };
    let (pty, pts) = pty_process::blocking::open().map_err(describe_failure)?;

    pty.resize(Size::new(rows, columns))
        .map_err(describe_failure)?;

    let child = Command::new(&command.program)
        .args(&command.arguments)
        .current_dir(directory)
        .envs(command.environment.iter().cloned())
        .env("TERM", TERMINAL_TYPE)
        .spawn(pts)
        .map_err(describe_failure)?;

    Ok(RunningProcess {
        pty: Arc::new(pty),
        child,
    })
}

fn spawn_reader(
    pty: Arc<Pty>,
    shared_state: Arc<Mutex<SessionState>>,
    generation: u64,
) -> Result<(), String> {
    std::thread::Builder::new()
        .name("digua-terminal-output".to_owned())
        .spawn(move || forward_output(&pty, &shared_state, generation))
        .map(|_| ())
        .map_err(|error| format!("the terminal output could not be read: {error}"))
}

fn forward_output(pty: &Pty, shared_state: &Mutex<SessionState>, generation: u64) {
    let mut reader = pty;
    let mut chunk = vec![0; READ_CHUNK_BYTES];

    loop {
        match reader.read(&mut chunk) {
            Ok(0) => break,
            Ok(read_bytes) => publish_output(shared_state, generation, &chunk[..read_bytes]),
            Err(error) if error.kind() == ErrorKind::Interrupted => {}
            Err(_) => break,
        }
    }

    finish_process(shared_state, generation);
}

fn publish_output(shared_state: &Mutex<SessionState>, generation: u64, output: &[u8]) {
    let mut state = lock_session(shared_state);

    if state.generation != generation {
        return;
    }

    state.scrollback.push(output);
    broadcast(&mut state, &TerminalEvent::Output(output.to_vec()));
}

fn finish_process(shared_state: &Mutex<SessionState>, generation: u64) {
    let mut state = lock_session(shared_state);

    if state.generation != generation {
        return;
    }

    let exit = state.process.take().map_or_else(
        || TerminalExit::create_failure("the terminal process was lost".to_owned()),
        wait_exit,
    );

    record_exit(&mut state, exit);
}

fn wait_exit(mut process: RunningProcess) -> TerminalExit {
    process.child.wait().map_or_else(
        |error| TerminalExit::create_failure(format!("the exit status is unknown: {error}")),
        TerminalExit::new,
    )
}

fn stop_process(mut process: RunningProcess) {
    let process_group = Pid::from_child(&process.child);

    let _ = kill_process_group(process_group, Signal::HUP);
    let _ = process.child.kill();
    let _ = process.child.wait();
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

    fn create_session(program: &str, arguments: &[&str]) -> TerminalSession {
        let command = TerminalCommand {
            program: program.to_owned(),
            arguments: arguments
                .iter()
                .map(|argument| (*argument).to_owned())
                .collect(),
            environment: Vec::new(),
        };
        let directory = std::env::temp_dir();

        TerminalSession::new(command, Box::new(move || directory.clone()))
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
    fn restarting_clears_the_replay_and_runs_the_command_again() {
        let session = create_session("cat", &[]);
        let attachment = session.attach();

        session.write_input(b"before\n").unwrap();
        collect_until(&attachment, |events| {
            collect_output(events).contains("before")
        });
        session.restart();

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

        assert!(
            attachment
                .exit
                .and_then(|exit| exit.failure)
                .is_some_and(|failure| failure.contains("/no/such/program"))
        );
    }

    #[test]
    fn the_size_set_before_the_start_is_what_the_program_sees() {
        let session = create_session("sh", &["-c", "stty size"]);

        session.resize(33, 101).unwrap();

        let attachment = session.attach();
        let events = collect_until(&attachment, has_exited);

        assert!(collect_output(&events).contains("33 101"));
    }
}
