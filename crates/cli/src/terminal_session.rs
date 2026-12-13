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
#[path = "terminal_session_tests.rs"]
mod tests;
