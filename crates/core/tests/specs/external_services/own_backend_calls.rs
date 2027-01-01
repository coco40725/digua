//! 功能：找出外部服務
//! 規則：打到自己後端的呼叫不算外部服務，對不上後端入口的才算

use digua_core::view::compose_report_extensions;

use crate::fixtures::extensions::{
    ORDER_FORM, SAVE_ORDER, build_inputs, build_request, build_shop_snapshot,
};

/// 前端用完整網址打自己的 `PUT /orders/*`，不列；付款服務照列
#[test]
fn external_call_for_a_request_that_reaches_our_backend_is_dropped() {
    let snapshot = build_shop_snapshot();
    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());
    let services: Vec<&str> = extensions
        .external_calls
        .iter()
        .map(|call| call.service.as_str())
        .collect();

    assert_eq!(services, ["payments.example.com"]);
}

/// 改打後端沒有的 `/carts/*`，就列成外部服務
#[test]
fn external_call_whose_request_matches_no_backend_entry_is_kept() {
    let mut snapshot = build_shop_snapshot();

    snapshot.outbound_requests = vec![build_request(SAVE_ORDER, "PUT", "/carts/*")];
    snapshot.external_calls[0].target = "PUT https://api.shop.example/carts/*".to_owned();

    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());

    assert_eq!(extensions.external_calls.len(), 2);
}

/// 送出呼叫的地方跟接上後端的請求不是同一個，外部呼叫照列
#[test]
fn external_call_from_another_symbol_is_kept_even_if_its_path_matches_a_request() {
    let mut snapshot = build_shop_snapshot();

    snapshot.external_calls[0].from = ORDER_FORM.to_owned();

    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());

    assert_eq!(extensions.external_calls.len(), 2);
}
