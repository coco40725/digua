//! 功能：最近開過的報告
//! 規則：每份報告附上規模：專案、資料表、外部服務、入口和改動的數量

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{
    StartPageFixture, TestResult, load_settled_analysis, send_request,
};

/// 舊報告沒有規模，沿用時會補上
#[test]
fn reusing_a_report_from_an_older_digua_fills_in_its_summary() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });

    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();
    load_settled_analysis(&server.address).unwrap();

    let project = json!({ "path": fixture.repository });
    let (_, listed_body) =
        send_request(&server.address, "POST", "/api/reports", Some(&project)).unwrap();
    let listed: Value = serde_json::from_str(&listed_body).unwrap();
    let label = listed[0]["label"].as_str().unwrap().to_owned();
    let source_path = find_report_source(&fixture, &label).unwrap();
    let mut old_source: Value =
        serde_json::from_str(&std::fs::read_to_string(&source_path).unwrap()).unwrap();

    old_source.as_object_mut().unwrap().remove("summary");
    std::fs::write(&source_path, old_source.to_string()).unwrap();
    send_request(&server.address, "POST", "/api/analysis", Some(&job)).unwrap();

    let reused = load_settled_analysis(&server.address).unwrap();
    let (_, relisted_body) =
        send_request(&server.address, "POST", "/api/reports", Some(&project)).unwrap();
    let relisted: Value = serde_json::from_str(&relisted_body).unwrap();

    assert_eq!(reused["reused"], true, "{reused}");
    assert!(relisted[0]["summary"].is_object(), "{relisted}");
}

fn find_report_source(fixture: &StartPageFixture, label: &str) -> TestResult<std::path::PathBuf> {
    let reports = fixture.root.path().join("cache/digua/reports");

    for project in std::fs::read_dir(reports)? {
        let candidate = project?.path().join(label).join("source.json");

        if candidate.is_file() {
            return Ok(candidate);
        }
    }

    Err(format!("no source.json for {label}").into())
}
