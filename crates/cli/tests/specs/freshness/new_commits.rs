//! 功能：跟 origin 比對
//! 規則：開著的報告會說 origin 上的 branch 或 MR 多了幾個 commit，不動本機 branch

#![cfg(unix)]

use std::time::Duration;

use serde_json::{Value, json};

use crate::fixtures::freshness::{
    analyze, build_branch_job, find_source, refresh_freshness, restart_server, start_watched_server,
};
use crate::fixtures::start_page_fixture::{StartPageFixture, read_commit, run_git, send_request};

const PAST_INTERVAL: Duration = Duration::from_millis(1100);

/// origin 多了 3 個 commit，畫面寫 3 個，本機 branch 不變
#[test]
fn the_open_report_learns_that_origin_has_new_commits_without_touching_local_branches() {
    let fixture = StartPageFixture::new().unwrap();
    let server = start_watched_server(&fixture).unwrap();
    let (before_report, _) =
        send_request(&server.address, "POST", "/api/freshness", Some(&json!({}))).unwrap();

    analyze(&server.address, &build_branch_job(&fixture)).unwrap();

    let local_head = read_commit(&fixture.repository, "feature/login").unwrap();
    let fresh = refresh_freshness(&server.address).unwrap();

    fixture.push_new_commits("feature/login", 3).unwrap();
    std::thread::sleep(PAST_INTERVAL);

    let behind = refresh_freshness(&server.address).unwrap();

    assert_eq!(before_report, 409);
    assert_eq!(fresh["state"], "fresh", "{fresh}");
    assert_eq!(fresh["outdated"], false);
    assert_eq!(behind["state"], "behind", "{behind}");
    assert_eq!(behind["branch"], "origin/feature/login");
    assert_eq!(behind["new_commits"], 3);
    assert!(behind["checked_at"].is_string(), "{behind}");
    assert_eq!(
        read_commit(&fixture.repository, "feature/login").unwrap(),
        local_head
    );
    assert_eq!(
        read_commit(&fixture.repository, "HEAD").unwrap(),
        local_head
    );
}

/// `!7` 多了 1 個 commit，報告會知道
#[test]
fn a_merge_request_report_watches_the_merge_request_ref() {
    let fixture = StartPageFixture::new().unwrap();
    let server = start_watched_server(&fixture).unwrap();
    let feature_commit = read_commit(&fixture.repository, "feature/login").unwrap();

    run_git(
        &fixture.origin(),
        &["update-ref", "refs/merge-requests/7/head", &feature_commit],
    )
    .unwrap();

    let job = json!({
        "repository": fixture.repository,
        "base": "origin/main",
        "head": "refs/digua/merge-requests/7/head",
        "merge_request": 7,
        "title": "!7 Add login",
        "remote_ref": "refs/merge-requests/7/head",
    });

    analyze(&server.address, &job).unwrap();
    refresh_freshness(&server.address).unwrap();
    fixture
        .push_new_commits("refs/merge-requests/7/head", 1)
        .unwrap();
    std::thread::sleep(PAST_INTERVAL);

    let behind = refresh_freshness(&server.address).unwrap();

    assert_eq!(behind["state"], "behind", "{behind}");
    assert_eq!(behind["branch"], "!7");
    assert_eq!(behind["new_commits"], 1);
}

/// 用 `--report` 打開的報告也會比對
#[test]
fn a_report_opened_with_the_report_flag_watches_the_branches_its_source_records() {
    let fixture = StartPageFixture::new().unwrap();
    let job = build_branch_job(&fixture);
    let analyzing_server = start_watched_server(&fixture).unwrap();

    analyze(&analyzing_server.address, &job).unwrap();
    drop(analyzing_server);

    let source_path = find_source(&fixture).unwrap();
    let report_folder = source_path.parent().unwrap().to_string_lossy().into_owned();
    let server = restart_server(&fixture, &["--report", &report_folder]).unwrap();
    let fresh = refresh_freshness(&server.address).unwrap();

    fixture.push_new_commits("feature/login", 2).unwrap();
    std::thread::sleep(PAST_INTERVAL);

    let behind = refresh_freshness(&server.address).unwrap();

    assert_eq!(fresh["state"], "fresh", "{fresh}");
    assert_eq!(fresh["rerun"], Value::Null, "{fresh}");
    assert_eq!(behind["state"], "behind", "{behind}");
    assert_eq!(behind["branch"], "origin/feature/login");
    assert_eq!(behind["new_commits"], 2);
}

/// 報告沒記錄是哪個 repo，就不比對
#[test]
fn a_report_flag_report_without_a_recorded_repo_is_not_watched() {
    let fixture = StartPageFixture::new().unwrap();
    let analyzing_server = start_watched_server(&fixture).unwrap();

    analyze(&analyzing_server.address, &build_branch_job(&fixture)).unwrap();
    drop(analyzing_server);

    let source_path = find_source(&fixture).unwrap();
    let mut source: Value =
        serde_json::from_str(&std::fs::read_to_string(&source_path).unwrap()).unwrap();

    source.as_object_mut().unwrap().remove("repository");
    std::fs::write(&source_path, source.to_string()).unwrap();

    let report_folder = source_path.parent().unwrap().to_string_lossy().into_owned();
    let server = restart_server(&fixture, &["--report", &report_folder]).unwrap();
    let (status, _) =
        send_request(&server.address, "POST", "/api/freshness", Some(&json!({}))).unwrap();

    assert_eq!(status, 404);
}
