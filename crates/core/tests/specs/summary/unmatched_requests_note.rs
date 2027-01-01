//! 功能：文字摘要
//! 規則：前端請求對不上後端時，摘要寫出幾個對不上並逐筆列出，沒有前端請求就不提

use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::{render_changed_method, render_view_summary};
use crate::support::{build_entrypoint, build_snapshot, replace_body_hash};

/// 唯一的請求 `GET /reports` 對不上，寫出數量並列出它
#[test]
fn unmatched_frontend_requests_are_listed_in_the_coverage() {
    let entrypoint = build_entrypoint("Controller.Get", "GET /orders");
    let mut base = build_snapshot(vec![entrypoint.clone()], Vec::new());

    base.outbound_requests = vec![digua_core::schema::OutboundRequest {
        from: "loadReports".to_owned(),
        target: digua_core::schema::RequestTarget::Http {
            method: "GET".to_owned(),
            path: "/reports".to_owned(),
        },
        speculative: false,
        evidence: None,
        via: None,
    }];

    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&entrypoint, "new");

    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("前端送出的請求 1 個，1 個對不上後端入口。"),
        "{summary}"
    );
    assert!(summary.contains("- `GET /reports`"), "{summary}");
}

/// 只有後端的專案，摘要沒有前端請求那一行
#[test]
fn coverage_has_no_request_line_without_frontend_requests() {
    let summary = render_changed_method(Vec::new());

    assert!(!summary.contains("前端送出的請求"), "{summary}");
}
