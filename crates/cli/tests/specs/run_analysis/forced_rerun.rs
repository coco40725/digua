//! 功能：執行和取消分析
//! 規則：按重新分析就一定重跑，不用存過的結果

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::freshness::{analyze, build_branch_job, find_source, start_watched_server};
use crate::fixtures::start_page::count_extractor_calls;
use crate::fixtures::start_page_fixture::{StartPageFixture, read_json};

/// commit 沒變，按重新分析還是會重跑；沒記錄分析版本的舊報告標成過舊，也會重跑
#[test]
fn force_and_a_source_without_the_analyzer_fingerprint_both_rerun_the_same_commits() {
    let fixture = StartPageFixture::new().unwrap();
    let server = start_watched_server(&fixture).unwrap();
    let job = build_branch_job(&fixture);

    analyze(&server.address, &job).unwrap();

    let rerun = read_json(&server.address, "/api/freshness").unwrap()["rerun"].clone();
    let forced = analyze(&server.address, &rerun).unwrap();
    let reused = analyze(&server.address, &job).unwrap();
    let source_path = find_source(&fixture).unwrap();
    let mut source: Value =
        serde_json::from_str(&std::fs::read_to_string(&source_path).unwrap()).unwrap();

    source
        .as_object_mut()
        .unwrap()
        .remove("analyzer_fingerprint");
    std::fs::write(&source_path, source.to_string()).unwrap();

    let outdated = read_json(&server.address, "/api/freshness").unwrap();
    let after_upgrade = analyze(&server.address, &job).unwrap();

    assert_eq!(rerun["force"], true, "{rerun}");
    assert_eq!(rerun["head"], "origin/feature/login");
    assert_eq!(forced["reused"], false, "{forced}");
    assert_eq!(reused["reused"], true, "{reused}");
    assert_eq!(source["digua_version"], env!("CARGO_PKG_VERSION"));
    assert_eq!(outdated["outdated"], true, "{outdated}");
    assert_eq!(after_upgrade["reused"], false, "{after_upgrade}");
}

/// 前後兩個版本都存過，重新分析時兩個都重讀
#[test]
fn analyzing_again_on_purpose_reads_both_revisions_even_when_they_were_saved() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let review_job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    });
    let forced_job = json!({
        "repository": fixture.repository,
        "base": "main",
        "head": "feature/login",
        "merge_request": null,
        "title": "main → feature/login",
        "force": true,
    });

    let first_calls = count_extractor_calls(&fixture, &server.address, &review_job).unwrap();
    let forced_calls = count_extractor_calls(&fixture, &server.address, &forced_job).unwrap();

    assert!(first_calls > 0);
    assert_eq!(forced_calls, first_calls);
}
