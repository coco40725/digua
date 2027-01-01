//! 功能：加入專案
//! 規則：挑資料夾時只列看得到的子資料夾，照名稱排，並標出哪些是 repo

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{StartPageFixture, send_request};

/// 從上層資料夾看得到 `shop`，並標成 repo；只給 `shop` 這種相對路徑會被拒絕
#[test]
fn folders_are_browsed_from_a_given_folder_and_a_relative_one_is_refused() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let root_folder = fixture.repository.parent().unwrap();

    let (listed, listed_body) = send_request(
        &server.address,
        "POST",
        "/api/folders",
        Some(&json!({ "path": root_folder })),
    )
    .unwrap();
    let (refused, _) = send_request(
        &server.address,
        "POST",
        "/api/folders",
        Some(&json!({ "path": "shop" })),
    )
    .unwrap();
    let listing: Value = serde_json::from_str(&listed_body).unwrap();
    let shop = listing["folders"]
        .as_array()
        .unwrap()
        .iter()
        .find(|child_folder| child_folder["name"] == "shop")
        .unwrap();

    assert_eq!(listed, 200, "{listed_body}");
    assert_eq!(listing["path"], json!(root_folder));
    assert_eq!(shop["is_repository"], true);
    assert_eq!(shop["path"], json!(fixture.repository));
    assert_eq!(refused, 400);
}
