//! 功能：選要分析的 branch 或 MR
//! 規則：貼上 MR 連結就認得出是哪個專案的第幾號，認不出來就拒絕

#![cfg(unix)]

use serde_json::json;

use crate::fixtures::merge_request_link::MERGE_REQUEST_LINK;
use crate::fixtures::start_page_fixture::{StartPageFixture, send_request};

/// 連結的專案不在最近用過的專案裡，訊息會說明
#[test]
fn a_link_to_a_repo_that_is_not_remembered_says_to_add_it_first() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server().unwrap();

    let (status, message) = send_request(
        &server.address,
        "POST",
        "/api/merge-request-link",
        Some(&json!({ "link": MERGE_REQUEST_LINK })),
    )
    .unwrap();

    assert_eq!(status, 400);
    assert!(
        message.starts_with("gitlab.example.com/shop/api is not one of your recent projects"),
        "{message}"
    );
}
