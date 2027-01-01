//! 功能：用指令查報告
//! 規則：agent 用指令問得到畫面正在看什麼

use std::process::Command;

use crate::fixtures::serve::{send_request, start_server};

/// 畫面正在看 `PUT /orders/{id}`，agent 下 `digua context` 就讀得到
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
