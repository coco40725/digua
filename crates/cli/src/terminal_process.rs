use std::fmt::Display;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::{Arc, Mutex, PoisonError};

use portable_pty::{Child, ChildKiller, CommandBuilder, MasterPty, PtySize};

use crate::terminal_command::TerminalCommand;
use crate::terminal_exit::TerminalExit;

const TERMINAL_TYPE: &str = "xterm-256color";

pub type ProcessOutput = Box<dyn Read + Send>;
pub type ProcessChild = Box<dyn Child + Send + Sync>;
pub type ProcessInput = Arc<Mutex<Box<dyn Write + Send>>>;

/// 跑在 PTY 裡的程式：寫輸入、改大小、關掉主控端，或整個停掉。Unix 用 `openpty`，Windows 用 `ConPTY`。
pub struct TerminalProcess {
    console: Option<Box<dyn MasterPty + Send>>,
    input: ProcessInput,
    killer: Box<dyn ChildKiller + Send + Sync>,
    process_id: Option<u32>,
}

impl TerminalProcess {
    pub fn spawn(
        command: &TerminalCommand,
        directory: &Path,
        (rows, columns): (u16, u16),
    ) -> Result<(Self, ProcessOutput, ProcessChild), String> {
        let describe_failure = |error| describe_spawn_failure(command, directory, &error);
        let pair = portable_pty::native_pty_system()
            .openpty(create_size(rows, columns))
            .map_err(describe_failure)?;
        let child = pair
            .slave
            .spawn_command(create_builder(command, directory))
            .map_err(describe_failure)?;

        drop(pair.slave);

        let output = pair.master.try_clone_reader().map_err(describe_failure)?;
        let input = pair.master.take_writer().map_err(describe_failure)?;
        let process = Self {
            console: Some(pair.master),
            input: Arc::new(Mutex::new(input)),
            killer: child.clone_killer(),
            process_id: child.process_id(),
        };

        Ok((process, output, child))
    }

    pub fn input(&self) -> ProcessInput {
        Arc::clone(&self.input)
    }

    pub fn resize(&self, rows: u16, columns: u16) -> Result<(), String> {
        let Some(console) = self.console.as_ref() else {
            return Ok(());
        };

        console
            .resize(create_size(rows, columns))
            .map_err(|error| format!("the terminal could not be resized: {error}"))
    }

    pub fn close_console(&mut self) -> Option<Box<dyn MasterPty + Send>> {
        self.console.take()
    }

    pub fn stop(mut self) {
        send_stop_signals(self.process_id, self.killer.as_mut());
        drop(self.console.take());
    }
}

pub fn write_input(input: &ProcessInput, bytes: &[u8]) -> Result<(), String> {
    let mut writer = input.lock().unwrap_or_else(PoisonError::into_inner);

    writer
        .write_all(bytes)
        .and_then(|()| writer.flush())
        .map_err(|error| format!("the terminal input could not be written: {error}"))
}

pub fn wait_child(child: ProcessChild) -> TerminalExit {
    let any_child: Box<dyn Child> = child;

    wait_native_child(any_child)
}

#[cfg(unix)]
fn wait_native_child(any_child: Box<dyn Child>) -> TerminalExit {
    use std::os::unix::process::ExitStatusExt;

    match any_child.downcast::<std::process::Child>() {
        Ok(mut native) => native.wait().map_or_else(
            |error| describe_wait_failure(&error),
            |status| TerminalExit::new(status.code(), status.signal()),
        ),
        Err(mut other) => wait_portable_child(other.as_mut()),
    }
}

#[cfg(not(unix))]
fn wait_native_child(mut any_child: Box<dyn Child>) -> TerminalExit {
    wait_portable_child(any_child.as_mut())
}

fn wait_portable_child(child: &mut dyn Child) -> TerminalExit {
    child.wait().map_or_else(
        |error| describe_wait_failure(&error),
        |status| TerminalExit::new(Some(status.exit_code().cast_signed()), None),
    )
}

fn describe_wait_failure(error: &std::io::Error) -> TerminalExit {
    TerminalExit::create_failure(format!("the exit status is unknown: {error}"))
}

#[cfg(unix)]
fn send_stop_signals(process_id: Option<u32>, _killer: &mut (dyn ChildKiller + Send + Sync)) {
    use rustix::process::{Pid, Signal, kill_process, kill_process_group};

    let Some(pid) = process_id
        .and_then(|raw_pid| i32::try_from(raw_pid).ok())
        .and_then(Pid::from_raw)
    else {
        return;
    };

    let _ = kill_process_group(pid, Signal::HUP);
    let _ = kill_process(pid, Signal::KILL);
}

#[cfg(not(unix))]
fn send_stop_signals(_process_id: Option<u32>, killer: &mut (dyn ChildKiller + Send + Sync)) {
    let _ = killer.kill();
}

fn describe_spawn_failure(
    command: &TerminalCommand,
    directory: &Path,
    error: &dyn Display,
) -> String {
    format!(
        "{} could not start in {}: {error}",
        command.describe(),
        directory.display()
    )
}

fn create_builder(command: &TerminalCommand, directory: &Path) -> CommandBuilder {
    let mut builder = CommandBuilder::new(&command.program);

    builder.args(&command.arguments);
    builder.cwd(directory);

    for (name, value) in &command.environment {
        builder.env(name, value);
    }

    builder.env("TERM", TERMINAL_TYPE);

    builder
}

fn create_size(rows: u16, columns: u16) -> PtySize {
    PtySize {
        rows,
        cols: columns,
        pixel_width: 0,
        pixel_height: 0,
    }
}
