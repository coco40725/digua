//! 功能：加入專案
//! 規則：選到 git repo 裡任何一層資料夾，都會加入整個 repo 並記住它；不在 repo 裡就說明原因

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{StartPageFixture, read_json, send_request};

/// 選 `shop/src` 會加入 `shop`；選不是 repo 的資料夾會被拒絕，並說它不在 git repo 裡
#[test]
fn a_project_is_checked_and_remembered() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let plain_folder = fixture.root.path().join("not-a-repo");

    std::fs::create_dir_all(&plain_folder).unwrap();

    let (refused, refused_message) = send_request(
        &server.address,
        "POST",
        "/api/projects",
        Some(&json!({ "path": plain_folder })),
    )
    .unwrap();
    let (added, added_body) = send_request(
        &server.address,
        "POST",
        "/api/projects",
        Some(&json!({ "path": fixture.repository.join("src") })),
    )
    .unwrap();
    let projects = read_json(&server.address, "/api/projects").unwrap();
    let added_project: Value = serde_json::from_str(&added_body).unwrap();

    assert_eq!(refused, 400);
    assert!(
        refused_message.ends_with("is not inside a git repository"),
        "{refused_message}"
    );
    assert_eq!(added, 200, "{added_body}");
    assert_eq!(added_project["name"], "shop");
    assert_eq!(projects["projects"][0]["path"], json!(fixture.repository));
    assert!(
        fixture
            .root
            .path()
            .join("config/digua/projects.json")
            .is_file()
    );
    assert!(projects["extractors"]["typescript"].is_string());
}
