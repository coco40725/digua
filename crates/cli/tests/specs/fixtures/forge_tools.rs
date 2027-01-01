#![cfg(unix)]

use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;

use crate::fixtures::start_page_fixture::{StartPageFixture, TestResult, link_programs, run_git};

const GITLAB_URL: &str = "https://gitlab.example.com/shop/api.git";
const GITHUB_URL: &str = "https://github.com/shop/api.git";

pub fn add_gitlab_remote(fixture: &StartPageFixture) -> TestResult<()> {
    run_git(
        &fixture.repository,
        &["remote", "add", "origin", GITLAB_URL],
    )
}

pub fn add_github_remote(fixture: &StartPageFixture) -> TestResult<()> {
    run_git(
        &fixture.repository,
        &["remote", "add", "origin", GITHUB_URL],
    )
}

pub fn create_tools_folder(fixture: &StartPageFixture) -> TestResult<PathBuf> {
    let tools = fixture.root.path().join("tools");

    link_programs(&tools, &["git", "cat"])?;

    Ok(tools)
}

pub fn create_answering_glab(fixture: &StartPageFixture, answer: &str) -> TestResult<PathBuf> {
    let tools = create_tools_folder(fixture)?;
    let glab = tools.join("glab");

    std::fs::write(&glab, format!("#!/bin/sh\necho '{answer}'\n"))?;
    std::fs::set_permissions(&glab, std::fs::Permissions::from_mode(0o755))?;

    Ok(tools)
}
