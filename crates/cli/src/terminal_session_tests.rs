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
