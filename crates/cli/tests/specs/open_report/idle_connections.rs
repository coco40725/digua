//! 功能：打開報告
//! 規則：有連線閒著不送資料，頁面照樣打得開

use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::{Duration, Instant};

use crate::fixtures::serve::{fetch_path, start_server};

/// 有 3 條連線閒著，另一個請求在 4 秒內得到回應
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

/// 連上 6 秒後才送請求，還是有回應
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
