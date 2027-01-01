//! 功能：加入專案
//! 規則：git 因為擁有者不同而不肯讀的 repo，會先問要不要信任，信任後才加入

#![cfg(unix)]

use std::path::Path;

use serde_json::{Value, json};

use crate::fixtures::start_page_fixture::{StartPageFixture, read_json, send_request};

/// 選到子資料夾 `src`，先說整個 repo 不受信任；按下信任後寫進 git 設定，專案也加進來
#[test]
fn a_repo_git_does_not_trust_is_offered_for_trust_and_added_once_trusted() {
    let fixture = StartPageFixture::new().unwrap();
    let home = fixture.root.path().join("home");

    let global_config = home.join(".gitconfig");

    std::fs::create_dir_all(&home).unwrap();

    let server = fixture
        .start_server_using(&[
            ("HOME", &home),
            ("GIT_CONFIG_GLOBAL", &global_config),
            ("GIT_CONFIG_NOSYSTEM", Path::new("1")),
            ("GIT_TEST_ASSUME_DIFFERENT_OWNER", Path::new("1")),
        ])
        .unwrap();
    let picked = json!({ "path": fixture.repository.join("src") });

    let (refused, refused_body) =
        send_request(&server.address, "POST", "/api/projects", Some(&picked)).unwrap();
    let (trusted, trusted_body) = send_request(
        &server.address,
        "POST",
        "/api/trusted-repositories",
        Some(&picked),
    )
    .unwrap();
    let refusal: Value = serde_json::from_str(&refused_body).unwrap();
    let git_config = std::fs::read_to_string(home.join(".gitconfig")).unwrap();
    let projects = read_json(&server.address, "/api/projects").unwrap();

    assert_eq!(refused, 409, "{refused_body}");
    assert_eq!(refusal["untrusted_repository"], json!(fixture.repository));
    assert_eq!(trusted, 200, "{trusted_body}");
    assert!(
        git_config.contains(&format!("directory = {}", fixture.repository.display())),
        "{git_config}"
    );
    assert_eq!(projects["projects"][0]["path"], json!(fixture.repository));
}

/// 對不是 repo 的資料夾按信任會被拒絕，git 設定不變
#[test]
fn a_folder_outside_any_repo_is_not_trusted() {
    let fixture = StartPageFixture::new().unwrap();
    let home = fixture.root.path().join("home");
    let plain_folder = fixture.root.path().join("not-a-repo");

    std::fs::create_dir_all(&home).unwrap();
    std::fs::create_dir_all(&plain_folder).unwrap();

    let server = fixture.start_server_using(&[("HOME", &home)]).unwrap();

    let (refused, _) = send_request(
        &server.address,
        "POST",
        "/api/trusted-repositories",
        Some(&json!({ "path": plain_folder })),
    )
    .unwrap();

    assert_eq!(refused, 400);
    assert!(!home.join(".gitconfig").exists());
}
