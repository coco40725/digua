//! 功能：執行和取消分析
//! 規則：digua、extractor、Node 或 .NET 換版後，同樣的 commit 會重新分析

#![cfg(unix)]

use crate::fixtures::freshness::{analyze, build_branch_job, restart_server, start_watched_server};
use crate::fixtures::start_page_fixture::{StartPageFixture, read_json};

/// 重新 build extractor 後，報告標成過舊，再分析會重跑一次，之後又能沿用
#[test]
fn a_rebuilt_extractor_reruns_the_same_commits_without_a_version_bump() {
    let fixture = StartPageFixture::new().unwrap();
    let server = start_watched_server(&fixture).unwrap();
    let job = build_branch_job(&fixture);

    analyze(&server.address, &job).unwrap();

    let reused = analyze(&server.address, &job).unwrap();
    let current = read_json(&server.address, "/api/freshness").unwrap();

    std::fs::write(fixture.extractor_file(), "rebuilt").unwrap();

    let outdated = read_json(&server.address, "/api/freshness").unwrap();
    let after_rebuild = analyze(&server.address, &job).unwrap();
    let reused_again = analyze(&server.address, &job).unwrap();

    assert_eq!(reused["reused"], true, "{reused}");
    assert_eq!(current["outdated"], false, "{current}");
    assert_eq!(outdated["outdated"], true, "{outdated}");
    assert_eq!(after_rebuild["reused"], false, "{after_rebuild}");
    assert_eq!(reused_again["reused"], true, "{reused_again}");
}

/// Node 從 `v22.1.0` 升到 `v24.0.0`，重開 digua 後會重跑
#[test]
fn an_upgraded_runtime_reruns_the_same_commits_after_a_restart() {
    let fixture = StartPageFixture::new().unwrap();
    let job = build_branch_job(&fixture);

    std::fs::write(fixture.runtime_version_file(), "v22.1.0").unwrap();

    let first_server = start_watched_server(&fixture).unwrap();

    analyze(&first_server.address, &job).unwrap();
    drop(first_server);

    let same_runtime_server = restart_server(&fixture, &[]).unwrap();
    let same_runtime = analyze(&same_runtime_server.address, &job).unwrap();

    drop(same_runtime_server);
    std::fs::write(fixture.runtime_version_file(), "v24.0.0").unwrap();

    let upgraded_server = restart_server(&fixture, &[]).unwrap();
    let upgraded = analyze(&upgraded_server.address, &job).unwrap();

    assert_eq!(same_runtime["reused"], true, "{same_runtime}");
    assert_eq!(upgraded["reused"], false, "{upgraded}");
}
