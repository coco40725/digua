//! 功能：檢查分析環境
//! 規則：逐項列出找到什麼，缺的才附安裝方式

#![cfg(unix)]

use serde_json::Value;

use crate::fixtures::start_page_fixture::{StartPageFixture, read_json};

/// 起始頁列出 git、.NET、Node、快取資料夾和兩個 extractor，不列自己正在用的 port
#[test]
fn the_start_page_lists_what_was_found_without_the_port_it_already_holds() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let setup = read_json(&server.address, "/api/doctor").unwrap();
    let checks = setup["checks"].as_array().unwrap();
    let ids: Vec<&str> = checks
        .iter()
        .map(|check| check["id"].as_str().unwrap())
        .collect();
    let find_check = |id: &str| {
        checks
            .iter()
            .find(|check| check["id"] == id)
            .cloned()
            .unwrap()
    };

    assert_eq!(
        ids,
        [
            "git",
            "dotnet",
            "node",
            "cache",
            "csharp-extractor",
            "typescript-extractor"
        ]
    );
    assert_eq!(find_check("git")["available"], true);
    assert_eq!(find_check("typescript-extractor")["available"], true);
    assert_eq!(find_check("cache")["purpose"], "Reports are saved here.");
    assert_eq!(find_check("cache")["hint"], Value::Null);
    assert_eq!(
        find_check("cache")["found"],
        fixture
            .root
            .path()
            .join("cache/digua")
            .display()
            .to_string()
    );
}
