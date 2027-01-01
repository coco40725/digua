//! 功能：終端機面板
//! 規則：沒指定指令時等使用者選，並列出已安裝的 agent 和 shell

#![cfg(unix)]

use serde_json::Value;

use crate::fixtures::terminal::{
    find_control, load_token, open_terminal, read_until, send_control, start_server_option,
};

/// 打開面板時什麼都沒跑，選了 `sh` 才啟動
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
