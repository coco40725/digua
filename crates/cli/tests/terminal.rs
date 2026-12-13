#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

mod support;

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::Value;
use tungstenite::client::IntoClientRequest;
use tungstenite::http::HeaderValue;
use tungstenite::{Message, WebSocket};

const TOKEN_START: &str = r#"<script id="digua-terminal-token" type="text/plain">"#;
const WAIT_LIMIT: Duration = Duration::from_secs(10);
const SAMPLE_KEY: &str = "dGhlIHNhbXBsZSBub25jZQ==";

struct RunningServer {
    child: Child,
    address: String,
}

impl Drop for RunningServer {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

struct TerminalReply {
    controls: Vec<Value>,
    output: String,
}

fn describe_error(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn start_server(
    report_directory: &Path,
    working_directory: &Path,
) -> Result<RunningServer, String> {
    start_server_option(report_directory, working_directory, Some("sh"))
}

fn start_server_option(
    report_directory: &Path,
    working_directory: &Path,
    terminal_command: Option<&str>,
) -> Result<RunningServer, String> {
    let mut command = Command::new(env!("CARGO_BIN_EXE_digua"));

    command.args(["serve", "--port", "0"]);

    if let Some(selected) = terminal_command {
        command.args(["--terminal-command", selected]);
    }

    let mut child = command
        .arg("--report")
        .arg(report_directory)
        .current_dir(working_directory)
        .env("XDG_CACHE_HOME", report_directory.join("test-cache"))
        .env("PS1", "$ ")
        .stdout(Stdio::piped())
        .spawn()
        .map_err(describe_error)?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let mut first_line = String::new();

    BufReader::new(stdout)
        .read_line(&mut first_line)
        .map_err(describe_error)?;

    let address = first_line
        .trim()
        .trim_start_matches("http://")
        .trim_end_matches('/')
        .to_owned();

    Ok(RunningServer { child, address })
}

fn send_request(address: &str, request: &str) -> Result<String, String> {
    let mut stream = TcpStream::connect(address).map_err(describe_error)?;
    let mut response = String::new();

    stream
        .write_all(request.as_bytes())
        .map_err(describe_error)?;
    stream
        .read_to_string(&mut response)
        .map_err(describe_error)?;

    Ok(response)
}

fn load_token(address: &str) -> Result<String, String> {
    let page = send_request(
        address,
        &format!("GET / HTTP/1.1\r\nHost: {address}\r\n\r\n"),
    )?;
    let (_, after_start) = page
        .split_once(TOKEN_START)
        .ok_or("the page has no token")?;
    let (token, _) = after_start
        .split_once("</script>")
        .ok_or("the token is not closed")?;

    Ok(token.to_owned())
}

fn open_terminal(address: &str, token: &str) -> Result<WebSocket<TcpStream>, String> {
    let mut request = format!("ws://{address}/api/terminal?token={token}")
        .into_client_request()
        .map_err(describe_error)?;
    let origin = HeaderValue::from_str(&format!("http://{address}")).map_err(describe_error)?;

    request.headers_mut().insert("Origin", origin);

    let stream = TcpStream::connect(address).map_err(describe_error)?;

    stream
        .set_read_timeout(Some(Duration::from_millis(100)))
        .map_err(describe_error)?;

    tungstenite::client(request, stream)
        .map(|(websocket, _)| websocket)
        .map_err(describe_error)
}

fn send_upgrade(
    address: &str,
    (host, origin): (&str, &str),
    token: &str,
) -> Result<String, String> {
    let mut stream = TcpStream::connect(address).map_err(describe_error)?;
    let mut status_line = [0_u8; 12];
    let request = format!(
        "GET /api/terminal?token={token} HTTP/1.1\r\nHost: {host}\r\nOrigin: {origin}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {SAMPLE_KEY}\r\nSec-WebSocket-Version: 13\r\n\r\n"
    );

    stream
        .write_all(request.as_bytes())
        .map_err(describe_error)?;
    stream
        .read_exact(&mut status_line)
        .map_err(describe_error)?;

    Ok(String::from_utf8_lossy(&status_line).into_owned())
}

fn read_until(
    websocket: &mut WebSocket<TcpStream>,
    is_done: impl Fn(&TerminalReply) -> bool,
) -> TerminalReply {
    let deadline = Instant::now() + WAIT_LIMIT;
    let mut reply = TerminalReply {
        controls: Vec::new(),
        output: String::new(),
    };

    while !is_done(&reply) && Instant::now() < deadline {
        match websocket.read() {
            Ok(Message::Text(control)) => reply
                .controls
                .extend(serde_json::from_str::<Value>(&control).ok()),
            Ok(Message::Binary(output)) => reply.output.push_str(&String::from_utf8_lossy(&output)),
            _ => {}
        }
    }

    reply
}

fn send_control(websocket: &mut WebSocket<TcpStream>, control: &str) -> Result<(), String> {
    websocket
        .send(Message::text(control))
        .map_err(describe_error)
}

fn find_control<'reply>(reply: &'reply TerminalReply, control_type: &str) -> Option<&'reply Value> {
    reply
        .controls
        .iter()
        .find(|control| control["type"] == control_type)
}

fn send_sized_commands(websocket: &mut WebSocket<TcpStream>) -> Result<TerminalReply, String> {
    send_control(websocket, r#"{"type":"resize","cols":91,"rows":27}"#)?;
    send_control(
        websocket,
        r#"{"type":"input","data":"pwd; stty size; echo =$((40+2))\r"}"#,
    )?;

    Ok(read_until(websocket, |reply| reply.output.contains("=42")))
}

#[test]
fn the_terminal_runs_in_the_serve_directory_and_replays_after_a_reconnect() {
    let report = tempfile::tempdir().unwrap();
    let working = tempfile::tempdir().unwrap();
    let server = start_server(report.path(), working.path()).unwrap();
    let token = load_token(&server.address).unwrap();
    let mut first = open_terminal(&server.address, &token).unwrap();
    let attached = read_until(&mut first, |reply| {
        find_control(reply, "attached").is_some()
    });

    assert_eq!(attached.controls[0]["command"], "sh");
    assert_eq!(attached.controls[0]["exit"], Value::Null);

    let typed = send_sized_commands(&mut first).unwrap();
    let focus_request = format!(
        "GET /api/focus HTTP/1.1\r\nHost: {}\r\n\r\n",
        server.address
    );
    let focus_while_connected = send_request(&server.address, &focus_request).unwrap();

    assert!(typed.output.contains(&working.path().display().to_string()));
    assert!(typed.output.contains("27 91"));
    assert!(focus_while_connected.starts_with("HTTP/1.1 200"));

    drop(first);

    let mut second = open_terminal(&server.address, &token).unwrap();
    let replayed = read_until(&mut second, |reply| reply.output.contains("=42"));

    assert!(find_control(&replayed, "attached").is_some());
    assert!(replayed.output.contains("=42"));
}

#[test]
fn digua_in_the_terminal_reads_the_served_report_without_report() {
    let report = tempfile::tempdir().unwrap();
    let working = tempfile::tempdir().unwrap();

    support::write_report(report.path()).unwrap();

    let server = start_server(report.path(), working.path()).unwrap();
    let token = load_token(&server.address).unwrap();
    let mut terminal = open_terminal(&server.address, &token).unwrap();

    read_until(&mut terminal, |reply| {
        find_control(reply, "attached").is_some()
    });
    send_control(
        &mut terminal,
        r#"{"type":"input","data":"digua query table orders; echo =$((40+4))\r"}"#,
    )
    .unwrap();

    let answered = read_until(&mut terminal, |reply| reply.output.contains("=44"));

    assert!(
        answered.output.contains("OrderRepository.Save"),
        "{}",
        answered.output
    );
}

#[test]
fn an_exit_is_reported_and_a_restart_runs_the_command_again() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path(), report.path()).unwrap();
    let token = load_token(&server.address).unwrap();
    let mut terminal = open_terminal(&server.address, &token).unwrap();

    read_until(&mut terminal, |reply| {
        find_control(reply, "attached").is_some()
    });
    send_control(&mut terminal, r#"{"type":"input","data":"exit 5\r"}"#).unwrap();

    let exited = read_until(&mut terminal, |reply| {
        find_control(reply, "exited").is_some()
    });

    assert_eq!(find_control(&exited, "exited").unwrap()["code"], 5);

    send_control(&mut terminal, r#"{"type":"restart"}"#).unwrap();
    send_control(
        &mut terminal,
        r#"{"type":"input","data":"echo =$((40+3))\r"}"#,
    )
    .unwrap();

    let restarted = read_until(&mut terminal, |reply| reply.output.contains("=43"));

    assert!(find_control(&restarted, "started").is_some());
    assert!(restarted.output.contains("=43"));
}

#[test]
fn without_a_forced_command_the_terminal_waits_for_the_user_choice() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server_option(report.path(), report.path(), None).unwrap();
    let token = load_token(&server.address).unwrap();
    let mut terminal = open_terminal(&server.address, &token).unwrap();
    let attached = read_until(&mut terminal, |reply| {
        find_control(reply, "attached").is_some()
    });
    let control = find_control(&attached, "attached").unwrap();
    let has_shell = control["presets"]
        .as_array()
        .is_some_and(|presets| presets.iter().any(|preset| preset["id"] == "shell"));

    assert_eq!(control["command"], "");
    assert_eq!(control["exit"], Value::Null);
    assert!(has_shell);

    send_control(&mut terminal, r#"{"type":"start","command":"sh"}"#).unwrap();
    send_control(
        &mut terminal,
        r#"{"type":"input","data":"echo =$((20+22))\r"}"#,
    )
    .unwrap();

    let started = read_until(&mut terminal, |reply| reply.output.contains("=42"));

    assert_eq!(find_control(&started, "started").unwrap()["command"], "sh");
    assert!(started.output.contains("=42"));
}

#[test]
fn only_the_served_page_with_the_token_may_open_the_terminal() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path(), report.path()).unwrap();
    let token = load_token(&server.address).unwrap();
    let address = server.address.as_str();
    let origin = format!("http://{address}");
    let page_headers = (address, origin.as_str());

    assert_eq!(
        send_upgrade(address, ("attacker.example", &origin), &token).unwrap(),
        "HTTP/1.1 403"
    );
    assert_eq!(
        send_upgrade(address, (address, "http://attacker.example"), &token).unwrap(),
        "HTTP/1.1 403"
    );
    assert_eq!(
        send_upgrade(address, page_headers, "").unwrap(),
        "HTTP/1.1 403"
    );
    assert_eq!(
        send_upgrade(address, page_headers, "0000").unwrap(),
        "HTTP/1.1 403"
    );
    assert_eq!(
        send_upgrade(address, page_headers, &token).unwrap(),
        "HTTP/1.1 101"
    );
}
