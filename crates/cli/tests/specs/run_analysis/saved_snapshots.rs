//! 功能：執行和取消分析
//! 規則：讀過的 commit 不會再讀一次，除非 extractor 換了或存檔壞了

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page::count_extractor_calls;
use crate::fixtures::start_page_fixture::{StartPageFixture, send_request};

/// 先看架構，再審同一個 branch，只多讀比較對象那一個版本
#[test]
fn an_architecture_view_reads_one_revision_once_and_a_review_reads_only_the_revision_it_lacks() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let architecture_job = json!({
        "repository": fixture.repository,
        "base": "feature/login",
        "head": "feature/login",
        "merge_request": null,
        "title": "系統架構：feature/login",
        "architecture_only": true,
    });
    let review_job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });

    let architecture_calls =
        count_extractor_calls(&fixture, &server.address, &architecture_job).unwrap();
    let (_, report_body) = send_request(&server.address, "GET", "/api/report", None).unwrap();
    let report: Value = serde_json::from_str(&report_body).unwrap();
    let review_calls = count_extractor_calls(&fixture, &server.address, &review_job).unwrap();

    assert_eq!(report["base"], report["head"]);
    assert!(architecture_calls > 0);
    assert_eq!(review_calls, architecture_calls);
}
