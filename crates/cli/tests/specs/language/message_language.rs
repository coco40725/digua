//! 功能：畫面語言
//! 規則：錯誤訊息照頁面選的語言寫；沒選就照瀏覽器，都沒有就用英文

#![cfg(unix)]

use serde_json::json;

use crate::fixtures::start_page_fixture::{StartPageFixture, send_request_headers};

/// 頁面選中文，或沒選但瀏覽器是中文，錯誤都寫「不在 git repo 裡」；頁面選英文就寫英文
#[test]
fn a_page_in_chinese_gets_failure_messages_in_chinese_and_others_in_english() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();
    let outside = json!({ "path": fixture.root.path() });
    let send = |headers: &str| {
        send_request_headers(
            &server.address,
            "POST",
            "/api/projects",
            Some(&outside),
            headers,
        )
        .unwrap()
        .1
    };

    let chosen_chinese = send("Cookie: digua.locale=zh-TW\r\n");
    let browser_chinese = send("Accept-Language: zh-TW,zh;q=0.9\r\n");
    let chosen_english = send("Cookie: digua.locale=en\r\nAccept-Language: zh-TW\r\n");
    let unspecified = send("");

    assert!(
        chosen_chinese.ends_with("不在 git repo 裡"),
        "{chosen_chinese}"
    );
    assert!(
        browser_chinese.ends_with("不在 git repo 裡"),
        "{browser_chinese}"
    );
    assert!(
        chosen_english.ends_with("is not inside a git repository"),
        "{chosen_english}"
    );
    assert!(
        unspecified.ends_with("is not inside a git repository"),
        "{unspecified}"
    );
}
