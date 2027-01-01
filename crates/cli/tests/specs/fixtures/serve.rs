use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::{Command, Stdio};

use crate::fixtures::running_server::RunningServer;

pub const TEST_CACHE_FOLDER: &str = "test-cache";

pub fn start_server(report_directory: &Path) -> Result<RunningServer, String> {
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

pub fn send_request(address: &str, request: &str) -> Result<String, String> {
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

pub fn fetch_path(address: &str, path: &str, host: &str) -> String {
    send_request(
        address,
        &format!("GET {path} HTTP/1.1\r\nHost: {host}\r\n\r\n"),
    )
    .unwrap_or_default()
}
