//! 功能：前端請求對到後端 API
//! 規則：前端路徑可以比後端多一段前綴，網址開頭算不出來時再多讓一段

use crate::fixtures::link::{build_http_request, list_linked_targets};

/// `/api/orders/*` 接到 `/orders/{id}`
#[test]
fn one_extra_frontend_prefix_is_allowed() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/api/orders/*")),
        ["Orders.Put"]
    );
}

/// `/api/v2/orders/*` 多了兩段，不接
#[test]
fn two_extra_frontend_prefixes_are_not_allowed() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/api/v2/orders/*")),
        Vec::<String>::new()
    );
}

/// 開頭算不出來的 `/*/api/orders/*`，照樣接到 `/orders/{id}`
#[test]
fn unknown_base_url_may_hide_a_prefix() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/*/api/orders/*")),
        ["Orders.Put"]
    );
}
