//! 功能：執行和取消分析
//! 規則：分析完自動打開報告；同樣的 commit 再分析一次，直接沿用做好的報告

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{
    StartPageFixture, load_settled_analysis, read_json, send_request,
};

/// 分析 `feature/login` 後打開報告；兩邊 commit 都沒變，第二次直接沿用
#[test]
fn an_analysis_opens_its_report_and_the_same_commits_reuse_it() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });
    let before = read_json(&server.address, "/api/session").unwrap();
    let (accepted, _) = send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();
    let first = load_settled_analysis(&server.address).unwrap();
    let session = read_json(&server.address, "/api/session").unwrap();
    let (report_status, _) = send_request(&server.address, "GET", "/api/report", None).unwrap();

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let second = load_settled_analysis(&server.address).unwrap();

    assert_eq!(before["report"], Value::Null);
    assert_eq!(accepted, 202);
    assert_eq!(first["state"], "finished", "{first}");
    assert_eq!(first["reused"], false);
    assert_eq!(session["report"]["title"], "main → feature/login");
    assert_eq!(session["report"]["base"], "main");
    assert_eq!(session["report"]["head"], "feature/login");
    assert_eq!(report_status, 200);
    assert_eq!(second["reused"], true);
}
