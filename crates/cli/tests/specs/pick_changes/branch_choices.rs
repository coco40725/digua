//! 功能：選要分析的 branch 或 MR
//! 規則：起始頁列出 repo 的 branch，並先挑好要跟哪個 branch 比

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{StartPageFixture, send_request};

/// 沒有 origin 的 repo 列出 `feature/login`、`main`，預設跟 `main` 比，並標明不支援列 MR
#[test]
fn a_repo_without_a_forge_lists_its_branches_and_a_default_base() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let (status, body) = send_request(
        &server.address,
        "POST",
        "/api/changes",
        Some(&json!({ "path": fixture.repository })),
    )
    .unwrap();
    let listing: Value = serde_json::from_str(&body).unwrap();

    assert_eq!(status, 200, "{body}");
    assert_eq!(listing["forge"], "other");
    assert_eq!(listing["forge_status"], "unsupported");
    assert_eq!(listing["branches"], json!(["feature/login", "main"]));
    assert_eq!(listing["default_base"], "main");
}
