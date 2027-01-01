#![cfg(unix)]

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::Value;
use tungstenite::client::IntoClientRequest;
use tungstenite::http::HeaderValue;
use tungstenite::{Message, WebSocket};

use crate::fixtures::running_server::RunningServer;
use crate::fixtures::terminal_reply::TerminalReply;

pub const TOKEN_START: &str = r#"<script id="digua-terminal-token" type="text/plain">"#;

pub const WAIT_LIMIT: Duration = Duration::from_secs(10);

pub fn describe_error(error: impl std::fmt::Display) -> String {
    error.to_string()
}

pub fn start_server(
    report_directory: &Path,
    working_directory: &Path,
) -> Result<RunningServer, String> {
    start_server_option(report_directory, working_directory, Some("sh"))
}

pub fn start_server_option(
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

pub fn send_request(address: &str, request: &str) -> Result<String, String> {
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

pub fn load_token(address: &str) -> Result<String, String> {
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

pub fn open_terminal(address: &str, token: &str) -> Result<WebSocket<TcpStream>, String> {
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

pub fn read_until(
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

pub fn send_control(websocket: &mut WebSocket<TcpStream>, control: &str) -> Result<(), String> {
    websocket
        .send(Message::text(control))
        .map_err(describe_error)
}

pub fn find_control<'reply>(
    reply: &'reply TerminalReply,
    control_type: &str,
) -> Option<&'reply Value> {
    reply
        .controls
        .iter()
        .find(|control| control["type"] == control_type)
}
