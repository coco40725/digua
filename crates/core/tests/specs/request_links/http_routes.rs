//! 功能：前端請求對到後端 API
//! 規則：HTTP 請求要方法相同、路徑每一段都對得上，才接到後端路由

use crate::fixtures::link::{build_http_request, list_linked_targets};

/// 前端 `PUT /orders/*` 接到 `PUT /orders/{id}`
#[test]
fn wildcard_segment_matches_a_route_parameter() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/orders/*")),
        ["Orders.Put"]
    );
}

/// 前端 `put /Orders/42` 接到 `PUT /orders/{id}`，大小寫不影響
#[test]
fn literal_segment_matches_a_route_parameter() {
    assert_eq!(
        list_linked_targets(build_http_request("put", "/Orders/42")),
        ["Orders.Put"]
    );
}

/// `DELETE /orders/*` 不會接到 `PUT /orders/{id}`
#[test]
fn different_method_does_not_link() {
    assert_eq!(
        list_linked_targets(build_http_request("DELETE", "/orders/*")),
        Vec::<String>::new()
    );
}

/// 後端沒限定方法的 `/legacy`，前端用 `POST` 也接得上
#[test]
fn route_without_a_verb_accepts_any_method() {
    assert_eq!(
        list_linked_targets(build_http_request("POST", "/legacy")),
        ["Orders.Any"]
    );
}
