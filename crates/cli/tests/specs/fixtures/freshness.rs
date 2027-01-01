#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{
    RunningServer, StartPageFixture, TestResult, load_settled_analysis, load_settled_freshness,
    send_request,
};

pub const QUICK_INTERVAL: &str = "1";

pub fn start_watched_server(fixture: &StartPageFixture) -> TestResult<RunningServer> {
    fixture.add_origin()?;

    fixture.start_server_passing(&[], &["--freshness-interval", QUICK_INTERVAL])
}

pub fn build_branch_job(fixture: &StartPageFixture) -> Value {
    json!({
        "repository": fixture.repository,
        "base": "origin/main",
        "head": "origin/feature/login",
        "merge_request": null,
        "title": "main → feature/login",
    })
}

pub fn analyze(address: &str, job: &Value) -> TestResult<Value> {
    send_request(address, "POST", "/api/analysis", Some(job))?;

    load_settled_analysis(address)
}

pub fn refresh_freshness(address: &str) -> TestResult<Value> {
    send_request(address, "POST", "/api/freshness", Some(&json!({})))?;

    load_settled_freshness(address)
}

pub fn restart_server(
    fixture: &StartPageFixture,
    extra_arguments: &[&str],
) -> TestResult<RunningServer> {
    let arguments: Vec<&str> = ["--freshness-interval", QUICK_INTERVAL]
        .into_iter()
        .chain(extra_arguments.iter().copied())
        .collect();

    fixture.start_server_passing(&[], &arguments)
}

pub fn find_source(fixture: &StartPageFixture) -> TestResult<std::path::PathBuf> {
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
