#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod support;

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{Child, Command, Stdio};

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
fn server_answers_notes_and_stores_the_context() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path()).unwrap();
    let body = r#"{"mode":"review","unit":"PUT /orders/{id}","selected":[]}"#;
    let notes = send_request(
        &server.address,
        &format!(
            "GET /api/notes HTTP/1.1\r\nHost: {}\r\n\r\n",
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

    assert!(notes.starts_with("HTTP/1.1 200 OK"), "{notes}");
    assert!(notes.ends_with("\r\n\r\n[]"), "{notes}");
    assert!(posted.starts_with("HTTP/1.1 204"), "{posted}");
    assert_eq!(context["unit"], "PUT /orders/{id}");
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
fn server_lists_a_feature_view_once_digua_view_feature_writes_it() {
    let report = tempfile::tempdir().unwrap();

    support::write_report(report.path()).unwrap();

    let server = start_server(report.path()).unwrap();
    let before = fetch_path(&server.address, "/api/views", &server.address);
    let produced = support::run_digua(
        report.path(),
        &[
            "view",
            "feature",
            "--seed",
            "OrderService.Load",
            "--name",
            "orders",
        ],
    )
    .unwrap();
    let after = split_body(&fetch_path(&server.address, "/api/views", &server.address));
    let fetched = split_body(&fetch_path(
        &server.address,
        "/api/views/orders",
        &server.address,
    ));

    assert_eq!(split_body(&before), serde_json::json!([]));
    assert_eq!(produced.status.code(), Some(0));
    assert_eq!(after[0]["name"], "orders");
    assert_eq!(after[0]["node_count"], 4);
    assert_eq!(fetched["kind"], "feature");
    assert_eq!(fetched["feature"]["name"], "orders");
}

#[test]
fn view_endpoint_refuses_unsafe_names_missing_views_and_foreign_hosts() {
    let report = tempfile::tempdir().unwrap();
    let server = start_server(report.path()).unwrap();
    let unsafe_name = fetch_path(
        &server.address,
        "/api/views/..%2Fview-data",
        &server.address,
    );
    let missing = fetch_path(&server.address, "/api/views/nothing", &server.address);
    let foreign = fetch_path(&server.address, "/api/views", "attacker.example");

    assert!(unsafe_name.starts_with("HTTP/1.1 400"), "{unsafe_name}");
    assert!(missing.starts_with("HTTP/1.1 404"), "{missing}");
    assert!(foreign.starts_with("HTTP/1.1 403"), "{foreign}");
}
