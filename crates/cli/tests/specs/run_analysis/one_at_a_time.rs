//! 功能：執行和取消分析
//! 規則：一次只跑一個分析，還在跑的時候不能再開一個，也不能打開別的報告

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page::{run_review, start_held_analysis};
use crate::fixtures::start_page_fixture::{
    StartPageFixture, TestResult, load_settled_analysis, send_request,
};

/// 分析跑到一半再開一個，會被拒絕並請人等它跑完；原本那個照樣跑完
#[test]
fn a_second_analysis_is_refused_until_the_first_finishes() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    start_held_analysis(&fixture, &server.address, false).unwrap();

    let second = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });
    let (status, message) =
        send_request(&server.address, "POST", "/api/analysis", Some(&second)).unwrap();

    std::fs::remove_file(fixture.extractor_hold_file()).unwrap();

    let first = load_settled_analysis(&server.address).unwrap();

    assert_eq!(status, 409);
    assert!(
        message.starts_with("Another analysis is still running"),
        "{message}"
    );
    assert_eq!(first["state"], "finished", "{first}");
    assert_eq!(first["title"], "系統架構：feature/login");
}

/// 分析跑到一半要打開做好的報告，會被拒絕；跑完後就打得開
#[test]
fn a_saved_report_opens_only_after_the_analysis_finishes() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    run_review(&fixture, &server.address).unwrap();

    let opening = find_first_report(&fixture, &server.address).unwrap();

    start_held_analysis(&fixture, &server.address, true).unwrap();

    let (running_status, message) =
        send_request(&server.address, "POST", "/api/reports/open", Some(&opening)).unwrap();

    std::fs::remove_file(fixture.extractor_hold_file()).unwrap();
    load_settled_analysis(&server.address).unwrap();

    let (finished_status, _) =
        send_request(&server.address, "POST", "/api/reports/open", Some(&opening)).unwrap();

    assert_eq!(running_status, 409);
    assert!(
        message.starts_with("An analysis is still running"),
        "{message}"
    );
    assert_eq!(finished_status, 200);
}

fn find_first_report(fixture: &StartPageFixture, server_address: &str) -> TestResult<Value> {
    let project = json!({ "path": fixture.repository });
    let (_, body) = send_request(server_address, "POST", "/api/reports", Some(&project))?;
    let listed: Value = serde_json::from_str(&body)?;

    Ok(json!({ "path": fixture.repository, "label": listed[0]["label"] }))
}
