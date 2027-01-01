//! 功能：執行和取消分析
//! 規則：兩個 branch 沒有共同的起點時，分析失敗並說出是哪兩個

#![cfg(unix)]

use serde_json::json;

use crate::fixtures::start_page_fixture::{
    StartPageFixture, load_settled_analysis, run_git, send_request,
};

/// `rewrite` 是另外從頭開始的 branch，跟 `main` 比會失敗，訊息寫出兩個名字
#[test]
fn a_branch_with_its_own_history_fails_naming_both_branches() {
    let fixture = StartPageFixture::new().unwrap();

    run_git(
        &fixture.repository,
        &["checkout", "--quiet", "--orphan", "rewrite"],
    )
    .unwrap();
    run_git(&fixture.repository, &["commit", "--quiet", "-m", "rewrite"]).unwrap();

    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "rewrite",
        "merge_request": null,
        "title": "main → rewrite",
    });

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let failed = load_settled_analysis(&server.address).unwrap();

    assert_eq!(failed["state"], "failed");
    assert!(
        failed["message"]
            .as_str()
            .unwrap()
            .contains("main and rewrite have no common starting point"),
        "{failed}"
    );
}
