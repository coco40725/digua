//! 功能：終端機面板
//! 規則：程式結束後顯示結束代碼，可以重新啟動

#![cfg(unix)]

use crate::fixtures::terminal::{
    find_control, load_token, open_terminal, read_until, send_control, start_server,
};

/// 程式以代碼 5 結束，畫面收到 5；重新啟動會再跑一次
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
