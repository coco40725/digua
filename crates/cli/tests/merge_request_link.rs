#![allow(clippy::disallowed_methods, clippy::disallowed_types)]
#![cfg(unix)]

mod start_support;

use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::{Value, json};
use start_support::{
    RunningServer, StartPageFixture, TestResult, load_settled_analysis, run_git, send_request,
};

const GITLAB_URL: &str = "https://gitlab.example.com/shop/api.git";
const MERGE_REQUEST_LINK: &str = "https://gitlab.example.com/shop/api/-/merge_requests/7/diffs";

fn add_gitlab_origin(fixture: &StartPageFixture) -> TestResult<()> {
    let bare = fixture.root.path().join("origin.git");
    let redirect_key = format!("url.{}.insteadOf", bare.display());

    run_git(
        fixture.root.path(),
        &[
            "init",
            "--bare",
            "--quiet",
            "--initial-branch=main",
            "origin.git",
        ],
    )?;
    run_git(
        &fixture.repository,
        &["remote", "add", "origin", GITLAB_URL],
    )?;
    run_git(&fixture.repository, &["config", &redirect_key, GITLAB_URL])?;
    run_git(
        &fixture.repository,
        &[
            "push",
            "--quiet",
            "origin",
            "main",
            "feature/login:refs/merge-requests/7/head",
        ],
    )?;
    run_git(&fixture.repository, &["fetch", "--quiet", "origin"])?;

    run_git(
        &fixture.repository,
        &["remote", "set-head", "origin", "main"],
    )
}

fn merge_feature_into_origin_main(fixture: &StartPageFixture) -> TestResult<()> {
    let later_file = fixture.repository.join("src/later.ts");

    run_git(&fixture.repository, &["checkout", "--quiet", "main"])?;
    run_git(
        &fixture.repository,
        &[
            "merge",
            "--quiet",
            "--no-ff",
            "-m",
            "Merge !7",
            "feature/login",
        ],
    )?;
    std::fs::write(later_file, "export const later = 1;\n")?;
    run_git(&fixture.repository, &["add", "."])?;
    run_git(
        &fixture.repository,
        &["commit", "--quiet", "-m", "after merge"],
    )?;
    run_git(
        &fixture.repository,
        &["branch", "--quiet", "-D", "feature/login"],
    )?;

    run_git(&fixture.repository, &["push", "--quiet", "origin", "main"])
}

fn load_commit(repository: &Path, revision: &str) -> TestResult<String> {
    let output = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args(["rev-parse", revision])
        .output()?;

    Ok(String::from_utf8(output.stdout)?.trim().to_owned())
}

fn analyze_link(server: &RunningServer, repository: &Path) -> TestResult<(Value, Value)> {
    send_request(
        &server.address,
        "POST",
        "/api/projects",
        Some(&json!({ "path": repository })),
    )?;

    let (_, lookup_body) = send_request(
        &server.address,
        "POST",
        "/api/merge-request-link",
        Some(&json!({ "link": MERGE_REQUEST_LINK })),
    )?;
    let lookup: Value = serde_json::from_str(&lookup_body)?;
    let job = json!({
        "repository": lookup["repository"],
        "base": "origin/main",
        "head": lookup["head"],
        "merge_request": lookup["number"],
        "title": lookup["title"],
        "remote_ref": lookup["remote_ref"],
    });

    send_request(&server.address, "POST", "/api/analysis", Some(&job))?;

    Ok((lookup, load_settled_analysis(&server.address)?))
}

fn read_report_source(fixture: &StartPageFixture) -> TestResult<Value> {
    let reports = fixture.root.path().join("cache/digua/reports");
    let project_folder: PathBuf = std::fs::read_dir(reports)?
        .next()
        .ok_or("no report folder")??
        .path();
    let source_text = std::fs::read_to_string(project_folder.join("mr-7/source.json"))?;

    Ok(serde_json::from_str(&source_text)?)
}

#[test]
fn a_pasted_link_finds_the_project_and_analyses_the_merge_request_ref() {
    let fixture = StartPageFixture::new().unwrap();

    add_gitlab_origin(&fixture).unwrap();

    let main_commit = load_commit(&fixture.repository, "main").unwrap();
    let feature_commit = load_commit(&fixture.repository, "feature/login").unwrap();
    let server = fixture.start_server().unwrap();

    let (lookup, analysis) = analyze_link(&server, &fixture.repository).unwrap();
    let source = read_report_source(&fixture).unwrap();
    let repository_root = std::fs::canonicalize(&fixture.repository).unwrap();

    assert_eq!(lookup["repository"], json!(repository_root), "{lookup}");
    assert_eq!(lookup["remote_ref"], "refs/merge-requests/7/head");
    assert_eq!(lookup["head"], "refs/digua/merge-requests/7/head");
    assert_eq!(analysis["state"], "finished", "{analysis}");
    assert_eq!(source["base_sha"], json!(main_commit));
    assert_eq!(source["head_sha"], json!(feature_commit));
}

#[test]
fn a_merged_merge_request_is_compared_against_main_before_the_merge() {
    let fixture = StartPageFixture::new().unwrap();

    add_gitlab_origin(&fixture).unwrap();

    let main_before_merge = load_commit(&fixture.repository, "main").unwrap();
    let feature_commit = load_commit(&fixture.repository, "feature/login").unwrap();

    merge_feature_into_origin_main(&fixture).unwrap();

    let server = fixture.start_server().unwrap();

    let (_, analysis) = analyze_link(&server, &fixture.repository).unwrap();
    let source = read_report_source(&fixture).unwrap();

    assert_eq!(analysis["state"], "finished", "{analysis}");
    assert_eq!(source["base_sha"], json!(main_before_merge));
    assert_eq!(source["head_sha"], json!(feature_commit));
}

#[test]
fn a_link_to_a_repo_that_is_not_remembered_says_to_add_it_first() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    let (status, message) = send_request(
        &server.address,
        "POST",
        "/api/merge-request-link",
        Some(&json!({ "link": MERGE_REQUEST_LINK })),
    )
    .unwrap();

    assert_eq!(status, 400);
    assert!(
        message.starts_with("gitlab.example.com/shop/api is not one of your recent projects"),
        "{message}"
    );
}
