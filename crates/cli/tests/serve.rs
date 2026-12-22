#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod support;

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

const TEST_CACHE_FOLDER: &str = "test-cache";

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

fn start_server(report_directory: &Path) -> Result<RunningServer, String> {
    let mut child = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["serve", "--port", "0", "--report"])
        .arg(report_directory)
        .env("XDG_CACHE_HOME", report_directory.join(TEST_CACHE_FOLDER))
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|error| error.to_string())?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let mut first_line = String::new();

    BufReader::new(stdout)
        .read_line(&mut first_line)
        .map_err(|error| error.to_string())?;

    let address = first_line
        .trim()
        .trim_start_matches("http://")
        .trim_end_matches('/')
        .to_owned();

    Ok(RunningServer { child, address })
}

fn send_request(address: &str, request: &str) -> Result<String, String> {
    let mut stream = TcpStream::connect(address).map_err(|error| error.to_string())?;
    let mut response = String::new();

    stream
        .write_all(request.as_bytes())
        .map_err(|error| error.to_string())?;
    stream
        .read_to_string(&mut response)
        .map_err(|error| error.to_string())?;

    Ok(response)
}

#[test]
fn server_answers_focus_and_stores_the_context() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path()).unwrap();
    let body = r#"{"mode":"review","unit":"PUT /orders/{id}","selected":[]}"#;
    let focus = send_request(
        &server.address,
        &format!(
            "GET /api/focus HTTP/1.1\r\nHost: {}\r\n\r\n",
            server.address
        ),
    )
    .unwrap();
    let posted = send_request(
        &server.address,
        &format!(
            "POST /api/context HTTP/1.1\r\nHost: {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
            server.address,
            body.len()
        ),
    )
    .unwrap();
    let context_output = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["context", "--report"])
        .arg(report.path())
        .output()
        .unwrap();
    let context: serde_json::Value = serde_json::from_slice(&context_output.stdout).unwrap();

    assert!(focus.starts_with("HTTP/1.1 200 OK"), "{focus}");
    assert!(focus.ends_with("\r\n\r\nnull"), "{focus}");
    assert!(posted.starts_with("HTTP/1.1 204"), "{posted}");
    assert_eq!(context["unit"], "PUT /orders/{id}");
}

fn run_context_outside_the_panel(report_directory: &Path) -> Result<std::process::Output, String> {
    Command::new(env!("CARGO_BIN_EXE_digua"))
        .arg("context")
        .env("XDG_CACHE_HOME", report_directory.join(TEST_CACHE_FOLDER))
        .env_remove("DIGUA_SERVE_STATE")
        .output()
        .map_err(|error| error.to_string())
}

#[test]
fn without_report_commands_read_the_report_open_in_the_running_serve_until_it_stops() {
    let report = tempfile::tempdir().unwrap();
    let mut server = start_server(report.path()).unwrap();
    let while_serving = run_context_outside_the_panel(report.path()).unwrap();
    let context: serde_json::Value = serde_json::from_slice(&while_serving.stdout).unwrap();

    assert_eq!(context["report"], report.path().display().to_string());

    server.child.kill().unwrap();
    server.child.wait().unwrap();

    let after_stopping = run_context_outside_the_panel(report.path()).unwrap();
    let message = String::from_utf8_lossy(&after_stopping.stderr);

    assert_eq!(after_stopping.status.code(), Some(1));
    assert!(message.contains("--report"), "{message}");
}

fn fetch_path(address: &str, path: &str, host: &str) -> String {
    send_request(
        address,
        &format!("GET {path} HTTP/1.1\r\nHost: {host}\r\n\r\n"),
    )
    .unwrap_or_default()
}

fn split_body(response: &str) -> serde_json::Value {
    let body = response.split_once("\r\n\r\n").map_or("", |(_, body)| body);

    serde_json::from_str(body).unwrap_or(serde_json::Value::Null)
}

#[test]
fn server_answers_null_until_digua_focus_writes_a_focus_and_again_after_clear() {
    let report = tempfile::tempdir().unwrap();

    support::write_report(report.path()).unwrap();

    let server = start_server(report.path()).unwrap();
    let before = fetch_path(&server.address, "/api/focus", &server.address);
    let focused = support::run_digua(
        report.path(),
        &["focus", "--seed", "OrderService.Load", "--name", "orders"],
    )
    .unwrap();
    let after = split_body(&fetch_path(&server.address, "/api/focus", &server.address));
    let cleared = support::run_digua(report.path(), &["focus", "--clear"]).unwrap();
    let after_clear = fetch_path(&server.address, "/api/focus", &server.address);

    assert!(before.starts_with("HTTP/1.1 200"), "{before}");
    assert_eq!(split_body(&before), serde_json::Value::Null);
    assert_eq!(focused.status.code(), Some(0));
    assert_eq!(after["name"], "orders");
    assert_eq!(
        after["request"]["seeds"],
        serde_json::json!(["OrderService.Load"])
    );
    assert_eq!(cleared.status.code(), Some(0));
    assert_eq!(split_body(&after_clear), serde_json::Value::Null);
}

#[test]
fn focus_endpoint_refuses_foreign_hosts_and_the_old_views_endpoint_is_gone() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path()).unwrap();
    let foreign = fetch_path(&server.address, "/api/focus", "attacker.example");
    let views = fetch_path(&server.address, "/api/views", &server.address);

    assert!(foreign.starts_with("HTTP/1.1 403"), "{foreign}");
    assert!(views.starts_with("HTTP/1.1 404"), "{views}");
}

fn read_first_lines_launched(report_directory: &Path, locale: &str) -> Result<Vec<String>, String> {
    let mut child = Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(["serve", "--port", "0", "--report"])
        .arg(report_directory)
        .env("XDG_CACHE_HOME", report_directory.join(TEST_CACHE_FOLDER))
        .env("DIGUA_LAUNCHER", "1")
        .env("LC_ALL", locale)
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|error| error.to_string())?;
    let mut reader = BufReader::new(child.stdout.take().ok_or("no stdout")?);
    let lines: Result<Vec<String>, String> = (0..2)
        .map(|_| {
            let mut line = String::new();

            reader
                .read_line(&mut line)
                .map_err(|error| error.to_string())?;

            Ok(line.trim_end().to_owned())
        })
        .collect();

    let _ = child.kill();
    let _ = child.wait();

    lines
}

#[test]
fn a_launcher_window_first_says_that_closing_it_stops_digua() {
    let report = tempfile::tempdir().unwrap();
    let chinese = read_first_lines_launched(report.path(), "zh_TW.UTF-8").unwrap();
    let english = read_first_lines_launched(report.path(), "C").unwrap();

    assert_eq!(chinese[0], "digua 正在執行，關掉這個視窗就會停止 digua。");
    assert!(chinese[1].starts_with("http://127.0.0.1:"), "{chinese:?}");
    assert_eq!(
        english[0],
        "digua is running. Closing this window stops digua."
    );
}

fn send_mechanism(address: &str, content_type: &str, body: &str) -> String {
    send_request(
        address,
        &format!(
            "POST /api/mechanism HTTP/1.1\r\nHost: {address}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\n\r\n{body}",
            body.len()
        ),
    )
    .unwrap_or_default()
}

#[test]
fn mechanism_endpoint_answers_what_digua_query_mechanism_answers() {
    let report = tempfile::tempdir().unwrap();

    support::write_draft_report(report.path()).unwrap();

    let server = start_server(report.path()).unwrap();
    let posted = send_mechanism(
        &server.address,
        "application/json",
        r#"{"seeds":"channel:app.draft"}"#,
    );
    let queried = support::run_digua(report.path(), &["query", "mechanism", "channel:app.draft"]);
    let queried_answer = queried
        .and_then(|output| support::parse_stdout(&output))
        .unwrap();
    let answer = split_body(&posted);

    assert!(posted.starts_with("HTTP/1.1 200"), "{posted}");
    assert_eq!(
        answer["channels"][0]["touches"][0]["symbol"],
        support::DRAFT_WRITER
    );
    assert_eq!(answer, queried_answer);
}

#[test]
fn mechanism_endpoint_rejects_a_seed_without_a_type_but_answers_a_typed_one() {
    let report = tempfile::tempdir().unwrap();

    support::write_draft_report(report.path()).unwrap();

    let server = start_server(report.path()).unwrap();
    let rejected = send_mechanism(&server.address, "application/json", r#"{"seeds":"draft"}"#);
    let answered = send_mechanism(
        &server.address,
        "application/json",
        r#"{"seeds":"kind:storage"}"#,
    );

    assert!(rejected.starts_with("HTTP/1.1 400"), "{rejected}");
    assert!(
        rejected.contains("needs a kind:, channel: or symbol: prefix"),
        "{rejected}"
    );
    assert!(answered.starts_with("HTTP/1.1 200"), "{answered}");
}

#[test]
fn mechanism_endpoint_only_takes_json() {
    let report = tempfile::tempdir().unwrap();

    support::write_draft_report(report.path()).unwrap();

    let server = start_server(report.path()).unwrap();
    let plain = send_mechanism(&server.address, "text/plain", r#"{"seeds":"kind:storage"}"#);

    assert!(plain.starts_with("HTTP/1.1 415"), "{plain}");
}

#[test]
fn connections_that_send_nothing_do_not_hold_up_other_requests() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path()).unwrap();
    let silent_connections: Vec<TcpStream> = (0..3)
        .map(|_| TcpStream::connect(&server.address).unwrap())
        .collect();
    let started = Instant::now();
    let focus = fetch_path(&server.address, "/api/focus", &server.address);
    let waited = started.elapsed();

    drop(silent_connections);

    assert!(focus.starts_with("HTTP/1.1 200 OK"), "{focus}");
    assert!(waited < Duration::from_secs(4), "{waited:?}");
}

#[test]
fn a_connection_opened_long_before_its_request_is_still_answered() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path()).unwrap();
    let mut early_connection = TcpStream::connect(&server.address).unwrap();
    let request = format!(
        "GET /api/focus HTTP/1.1\r\nHost: {}\r\n\r\n",
        server.address
    );
    let mut response = String::new();

    std::thread::sleep(Duration::from_secs(6));
    early_connection.write_all(request.as_bytes()).unwrap();
    early_connection.read_to_string(&mut response).unwrap();

    assert!(response.starts_with("HTTP/1.1 200 OK"), "{response}");
}
