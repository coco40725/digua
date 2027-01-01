//! 功能：本機伺服器的存取限制
//! 規則：只有 digua 自己的頁面帶對的 token，才能開終端機

#![cfg(unix)]

use std::io::{Read, Write};
use std::net::TcpStream;

use crate::fixtures::terminal::{describe_error, load_token, start_server};

const SAMPLE_KEY: &str = "dGhlIHNhbXBsZSBub25jZQ==";

/// 主機不對、來自別的網站、沒帶 token、token 錯都被拒絕，全對才連得上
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
