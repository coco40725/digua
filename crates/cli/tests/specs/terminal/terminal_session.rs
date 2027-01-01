//! 功能：終端機面板
//! 規則：終端機在 digua serve 的資料夾執行，大小跟畫面一致，重新連線後看得到之前的輸出

#![cfg(unix)]

use std::net::TcpStream;

use serde_json::Value;
use tungstenite::WebSocket;

use crate::fixtures::terminal::{
    find_control, load_token, open_terminal, read_until, send_control, send_request, start_server,
};
use crate::fixtures::terminal_reply::TerminalReply;

/// 畫面是 27 列 91 欄，終端機裡的程式也看到這個大小；斷線重連後，之前的輸出還在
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

fn send_sized_commands(websocket: &mut WebSocket<TcpStream>) -> Result<TerminalReply, String> {
    send_control(websocket, r#"{"type":"resize","cols":91,"rows":27}"#)?;
    send_control(
        websocket,
        r#"{"type":"input","data":"pwd; stty size; echo =$((40+2))\r"}"#,
    )?;

    Ok(read_until(websocket, |reply| reply.output.contains("=42")))
}
