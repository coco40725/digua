//! 功能：選要分析的 branch 或 MR
//! 規則：沒裝 `gh` 或 `glab` 時，MR 清單標成工具沒安裝，不算失敗，照樣可以挑 branch

#![cfg(unix)]

use std::path::Path;

use serde_json::{Value, json};

use crate::fixtures::forge_tools::{
    add_github_remote, add_gitlab_remote, create_answering_glab, create_tools_folder,
};
use crate::fixtures::start_page_fixture::{StartPageFixture, TestResult, send_request};

const OPEN_MERGE_REQUESTS: &str = r#"[{"iid": 7, "title": "登入", "source_branch": "feature/login", "target_branch": "main", "author": {"username": "coco"}}]"#;

/// origin 在 GitLab、沒裝 `glab`：標成沒安裝，branch 照樣列出；GitHub 則是說沒裝 `gh`
#[test]
fn a_missing_tool_is_named_and_the_branches_are_still_listed() {
    let gitlab = StartPageFixture::new().unwrap();
    let github = StartPageFixture::new().unwrap();

    add_gitlab_remote(&gitlab).unwrap();
    add_github_remote(&github).unwrap();

    for (fixture, tool) in [(&gitlab, "glab"), (&github, "gh")] {
        let tools = create_tools_folder(fixture).unwrap();
        let listing = load_changes(fixture, &tools).unwrap();

        assert_eq!(listing["forge_status"], "missing", "{listing}");
        assert_eq!(listing["forge_tool"], tool);
        assert_eq!(listing["forge_message"], Value::Null);
        assert_eq!(listing["branches"], json!(["feature/login", "main"]));
    }
}

/// 裝了 `glab` 就列出開著的 `!7`
#[test]
fn an_installed_tool_lists_the_open_merge_requests() {
    let fixture = StartPageFixture::new().unwrap();

    add_gitlab_remote(&fixture).unwrap();

    let tools = create_answering_glab(&fixture, OPEN_MERGE_REQUESTS).unwrap();
    let listing = load_changes(&fixture, &tools).unwrap();

    assert_eq!(listing["forge_status"], "listed", "{listing}");
    assert_eq!(listing["merge_requests"][0]["number"], 7);
}

fn load_changes(fixture: &StartPageFixture, tools: &Path) -> TestResult<Value> {
    let server = fixture.start_server_using(&[("PATH", tools)])?;
    let project = json!({ "path": fixture.repository });
    let (status, body) = send_request(&server.address, "POST", "/api/changes", Some(&project))?;

    if status != 200 {
        return Err(format!("listing changes answered {status}: {body}").into());
    }

    Ok(serde_json::from_str(&body)?)
}
