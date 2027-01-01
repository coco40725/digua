//! 功能：用指令查報告
//! 規則：沒指定報告時，指令讀正在開著的那份

#![cfg(unix)]

use std::path::Path;

use serde_json::{Value, json};

use crate::fixtures::sample_report;
use crate::fixtures::start_page_fixture::{StartPageFixture, load_settled_analysis, send_request};
use crate::fixtures::terminal::{
    find_control, load_token, open_terminal, read_until, send_control, start_server,
};

/// 起始頁還沒打開報告時指令失敗；分析完打開後，指令讀的就是那一份
#[test]
fn commands_without_report_follow_the_report_the_start_page_opens() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });
    let before = run_context_outside_the_panel(&fixture).unwrap();

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();
    load_settled_analysis(&server.address).unwrap();

    let after = run_context_outside_the_panel(&fixture).unwrap();
    let context: Value = serde_json::from_slice(&after.stdout).unwrap();
    let report_folder = Path::new(context["report"].as_str().unwrap());

    assert_eq!(before.status.code(), Some(1));
    assert_eq!(after.status.code(), Some(0));
    assert!(report_folder.starts_with(fixture.root.path().join("cache/digua/reports")));
    assert!(report_folder.join("view-data.json").is_file());
}

/// 在終端機面板查 `orders` 表，直接查到 `OrderRepository.Save`
#[test]
fn digua_in_the_terminal_reads_the_served_report_without_report() {
    let report = tempfile::tempdir().unwrap();
    let working = tempfile::tempdir().unwrap();

    sample_report::write_report(report.path()).unwrap();

    let server = start_server(report.path(), working.path()).unwrap();
    let token = load_token(&server.address).unwrap();
    let mut terminal = open_terminal(&server.address, &token).unwrap();

    read_until(&mut terminal, |reply| {
        find_control(reply, "attached").is_some()
    });
    send_control(
        &mut terminal,
        r#"{"type":"input","data":"digua query table orders; echo =$((40+4))\r"}"#,
    )
    .unwrap();

    let answered = read_until(&mut terminal, |reply| reply.output.contains("=44"));

    assert!(
        answered.output.contains("OrderRepository.Save"),
        "{}",
        answered.output
    );
}

fn run_context_outside_the_panel(
    fixture: &StartPageFixture,
) -> Result<std::process::Output, String> {
    std::process::Command::new(env!("CARGO_BIN_EXE_digua"))
        .arg("context")
        .env("XDG_CACHE_HOME", fixture.root.path().join("cache"))
        .env_remove("DIGUA_SERVE_STATE")
        .output()
        .map_err(|error| error.to_string())
}
