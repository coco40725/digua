//! 功能：選要分析的 branch 或 MR
//! 規則：貼連結查不到 MR 的目標 branch 時，說明原因，先跟 repo 的預設 branch 比

#![cfg(unix)]

use std::path::Path;

use serde_json::{Value, json};

use crate::fixtures::forge_tools::{add_gitlab_remote, create_answering_glab, create_tools_folder};
use crate::fixtures::merge_request_link::MERGE_REQUEST_LINK;
use crate::fixtures::start_page_fixture::{StartPageFixture, TestResult, send_request};

const MERGE_REQUEST: &str = r#"{"iid": 7, "title": "登入", "source_branch": "feature/login", "target_branch": "release", "author": {"username": "coco"}}"#;

/// 沒裝 `glab`，目標 branch 留空，說明先用預設 branch；標題只有 `!7`
#[test]
fn without_the_tool_the_note_says_the_default_branch_is_used() {
    let fixture = StartPageFixture::new().unwrap();

    add_gitlab_remote(&fixture).unwrap();

    let tools = create_tools_folder(&fixture).unwrap();
    let lookup = find_merge_request(&fixture, &tools).unwrap();
    let note = lookup["base_note"].as_str().unwrap();

    assert_eq!(lookup["base"], Value::Null, "{lookup}");
    assert!(note.contains("glab is not installed here"), "{note}");
    assert!(
        note.contains("Using the repository's default branch as the base for now"),
        "{note}"
    );
}

/// 裝了 `glab` 就查得到，目標是 `origin/release`，沒有說明
#[test]
fn with_the_tool_the_target_branch_is_the_base() {
    let fixture = StartPageFixture::new().unwrap();

    add_gitlab_remote(&fixture).unwrap();

    let tools = create_answering_glab(&fixture, MERGE_REQUEST).unwrap();
    let lookup = find_merge_request(&fixture, &tools).unwrap();

    assert_eq!(lookup["base"], "origin/release", "{lookup}");
    assert_eq!(lookup["base_note"], Value::Null);
}

fn find_merge_request(fixture: &StartPageFixture, tools: &Path) -> TestResult<Value> {
    let server = fixture.start_server_using(&[("PATH", tools)])?;
    let project = json!({ "path": fixture.repository });
    let link = json!({ "link": MERGE_REQUEST_LINK });

    send_request(&server.address, "POST", "/api/projects", Some(&project))?;

    let (status, body) = send_request(
        &server.address,
        "POST",
        "/api/merge-request-link",
        Some(&link),
    )?;

    if status != 200 {
        return Err(format!("the link answered {status}: {body}").into());
    }

    Ok(serde_json::from_str(&body)?)
}
