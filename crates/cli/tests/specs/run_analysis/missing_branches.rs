//! 功能：執行和取消分析
//! 規則：branch 找不到時分析失敗，並說出是哪個 branch

#![cfg(unix)]

use serde_json::json;

use crate::fixtures::start_page_fixture::{StartPageFixture, load_settled_analysis, send_request};

/// 分析 `no-such-branch`，訊息說 repo 裡沒有它，也沒有報告被打開
#[test]
fn a_branch_that_does_not_exist_fails_with_the_git_message() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "no-such-branch",
        "merge_request": null,
        "title": "broken",
    });

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let failed = load_settled_analysis(&server.address).unwrap();
    let (report_status, _) = send_request(&server.address, "GET", "/api/report", None).unwrap();

    assert_eq!(failed["state"], "failed");
    assert!(
        failed["message"]
            .as_str()
            .unwrap()
            .contains("no-such-branch is not in the repository"),
        "{failed}"
    );
    assert_eq!(report_status, 409);
}
