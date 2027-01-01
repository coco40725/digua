//! 功能：打開報告
//! 規則：預覽原始碼顯示報告那個 commit 的內容，commit 裡沒有才讀現在的檔案

#![cfg(unix)]

use serde_json::{Value, json};

use crate::fixtures::start_page::run_review;
use crate::fixtures::start_page_fixture::{StartPageFixture, TestResult, send_request};

/// 分析後又改了 `src/order.ts`，預覽還是分析時的內容；後來才加的 `src/later.ts` 顯示現在的內容
#[test]
fn a_file_changed_after_the_analysis_is_previewed_as_it_was() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    run_review(&fixture, &server.address).unwrap();
    std::fs::write(
        fixture.repository.join("src/order.ts"),
        "export const total = 3;\n",
    )
    .unwrap();
    std::fs::write(
        fixture.repository.join("src/later.ts"),
        "export const later = 1;\n",
    )
    .unwrap();

    let changed = load_preview(&server.address, "src/order.ts").unwrap();
    let added = load_preview(&server.address, "src/later.ts").unwrap();

    assert_eq!(changed["lines"], json!(["export const total = 2;"]));
    assert_eq!(added["lines"], json!(["export const later = 1;"]));
}

fn load_preview(server_address: &str, path: &str) -> TestResult<Value> {
    let wanted = json!({ "path": path });
    let (status, body) = send_request(server_address, "POST", "/api/source", Some(&wanted))?;

    if status != 200 {
        return Err(format!("the preview answered {status}: {body}").into());
    }

    Ok(serde_json::from_str(&body)?)
}
