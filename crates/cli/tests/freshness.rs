#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

mod start_support;

use std::time::Duration;

use serde_json::{Value, json};
use start_support::{
    RunningServer, StartPageFixture, TestResult, load_settled_analysis, load_settled_freshness,
    read_commit, read_json, run_git, send_request,
};

const QUICK_INTERVAL: &str = "1";
const SLOW_INTERVAL: &str = "300";
const FIRST_RETRY_SECONDS: u64 = 15;
const PAST_INTERVAL: Duration = Duration::from_millis(1100);

fn start_watched_server(fixture: &StartPageFixture) -> TestResult<RunningServer> {
    fixture.add_origin()?;

    fixture.start_server_passing(&[], &["--freshness-interval", QUICK_INTERVAL])
}

fn build_branch_job(fixture: &StartPageFixture) -> Value {
    json!({
        "repository": fixture.repository,
        "base": "origin/main",
        "head": "origin/feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    })
}

fn analyze(address: &str, job: &Value) -> TestResult<Value> {
    send_request(address, "POST", "/api/analysis", Some(job))?;

    load_settled_analysis(address)
}

fn refresh_freshness(address: &str) -> TestResult<Value> {
    send_request(address, "POST", "/api/freshness", Some(&json!({})))?;

    load_settled_freshness(address)
}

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

fn restart_server(
    fixture: &StartPageFixture,
    extra_arguments: &[&str],
) -> TestResult<RunningServer> {
    let arguments: Vec<&str> = ["--freshness-interval", QUICK_INTERVAL]
        .into_iter()
        .chain(extra_arguments.iter().copied())
        .collect();

    fixture.start_server_passing(&[], &arguments)
}

#[test]
fn a_failed_fetch_is_unknown_with_git_s_reason_and_retried_before_the_interval() {
    let fixture = StartPageFixture::new().unwrap();

    fixture.add_origin().unwrap();

    let server = fixture
        .start_server_passing(&[], &["--freshness-interval", SLOW_INTERVAL])
        .unwrap();

    analyze(&server.address, &build_branch_job(&fixture)).unwrap();
    run_git(
        &fixture.repository,
        &["remote", "set-url", "origin", "/nowhere/origin.git"],
    )
    .unwrap();

    let unknown = refresh_freshness(&server.address).unwrap();

    assert_eq!(unknown["state"], "unknown", "{unknown}");
    assert!(
        unknown["error"]
            .as_str()
            .is_some_and(|reason| reason.contains("origin")),
        "{unknown}"
    );
    assert!(unknown["checked_at"].is_string(), "{unknown}");
    assert_eq!(unknown["failures"], 1, "{unknown}");
    assert!(
        unknown["retry_in_seconds"]
            .as_u64()
            .is_some_and(|seconds| (1..=FIRST_RETRY_SECONDS).contains(&seconds)),
        "{unknown}"
    );
}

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

#[test]
fn checks_stay_off_when_the_interval_is_zero() {
    let fixture = StartPageFixture::new().unwrap();

    fixture.add_origin().unwrap();

    let server = fixture
        .start_server_passing(&[], &["--freshness-interval", "0"])
        .unwrap();

    analyze(&server.address, &build_branch_job(&fixture)).unwrap();

    let off = refresh_freshness(&server.address).unwrap();

    assert_eq!(off["enabled"], false, "{off}");
    assert_eq!(off["checked_at"], Value::Null);
    assert!(off["rerun"].is_object(), "{off}");
}

fn find_source(fixture: &StartPageFixture) -> TestResult<std::path::PathBuf> {
    let reports = fixture.root.path().join("cache/digua/reports");

    for project in std::fs::read_dir(reports)? {
        let candidate = project?
            .path()
            .join("branch-origin-feature-login")
            .join("source.json");

        if candidate.is_file() {
            return Ok(candidate);
        }
    }

    Err("no source.json".into())
}
