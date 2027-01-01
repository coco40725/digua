//! 功能：執行和取消分析
//! 規則：從 origin 抓 branch 失敗時，分析失敗並附上 git 的訊息

#![cfg(unix)]

use serde_json::json;

use crate::fixtures::start_page_fixture::{StartPageFixture, load_settled_analysis, send_request};

/// origin 的資料夾被刪掉了，訊息說抓不到，也附上 git 說的那個路徑
#[test]
fn a_missing_origin_fails_with_what_git_said() {
    let fixture = StartPageFixture::new().unwrap();

    fixture.add_origin().unwrap();
    std::fs::remove_dir_all(fixture.origin()).unwrap();

    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "origin/main",
        "head": "origin/feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let failed = load_settled_analysis(&server.address).unwrap();
    let message = failed["message"].as_str().unwrap();

    assert_eq!(failed["state"], "failed");
    assert!(
        message.contains("Fetching branches from origin failed. git said:"),
        "{message}"
    );
    assert!(message.contains("origin.git"), "{message}");
}
