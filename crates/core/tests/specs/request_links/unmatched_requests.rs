//! 功能：前端請求對到後端 API
//! 規則：對不上後端的請求逐筆列出並計數，猜出來的請求和打外部服務的請求不算

use digua_core::link::link_requests;
use digua_core::schema::{ExternalCall, ExternalCallKind, GraphqlOperation};

use crate::fixtures::impact::trace_backend_change;
use crate::fixtures::link::{
    build_backend, build_graphql_request, build_http_request, list_linked_targets,
};

/// 三個請求目標有兩個對不上，列出 `Query.customers` 和 `GET /reports`
#[test]
fn every_unmatched_root_field_is_counted() {
    let request = build_graphql_request(GraphqlOperation::Query, &["orders", "customers"]);
    let linked = link_requests(&build_backend(vec![
        request,
        build_http_request("GET", "/reports"),
    ]));

    assert_eq!(linked.target_count, 3);
    assert_eq!(
        linked.unmatched_targets,
        ["Query.customers", "GET /reports"]
    );
}

/// 從多個可能值猜出來的請求對不上時不列，確定的請求照列
#[test]
fn speculative_request_that_matches_nothing_is_not_counted() {
    let mut speculative = build_http_request("POST", "/reports");
    let certain = build_http_request("POST", "/exports");

    speculative.speculative = true;

    let linked = link_requests(&build_backend(vec![speculative, certain]));

    assert_eq!(linked.target_count, 1);
    assert_eq!(linked.unmatched_targets, ["POST /exports"]);
}

/// 猜出來的請求對得上時，照樣接到後端
#[test]
fn speculative_request_that_matches_is_linked() {
    let mut request = build_http_request("PUT", "/orders/*");

    request.speculative = true;

    assert_eq!(list_linked_targets(request), ["Orders.Put"]);
}

/// 打付款服務的請求不算對不上，只列 `GET /missing`
#[test]
fn unmatched_request_that_is_also_an_external_call_is_not_counted_as_unmatched() {
    let mut snapshot = build_backend(vec![
        build_http_request("POST", "/v1/charges"),
        build_http_request("GET", "/missing"),
    ]);

    snapshot.external_calls = vec![ExternalCall {
        from: "ts:web/api.ts:send".to_owned(),
        service: "payments.example.com".to_owned(),
        kind: ExternalCallKind::Http,
        target: "POST https://payments.example.com/v1/charges".to_owned(),
        heuristic: false,
        location: None,
    }];

    let linked = link_requests(&snapshot);

    assert_eq!(linked.unmatched_targets, ["GET /missing"]);
    assert_eq!(linked.target_count, 1);
}

/// `POST /api/graphql` 只是 GraphQL 的傳輸端點，不接也不計數
#[test]
fn request_to_the_graphql_endpoint_is_neither_linked_nor_counted() {
    let linked = link_requests(&build_backend(vec![build_http_request(
        "POST",
        "/api/graphql",
    )]));

    assert_eq!(linked.target_count, 0);
    assert_eq!(linked.unmatched_targets, Vec::<String>::new());
}

/// 前端唯一的請求接得上，報告寫一個請求、沒有對不上的
#[test]
fn report_counts_frontend_request_targets() {
    let report = trace_backend_change(Vec::new(), Vec::new());

    assert_eq!(report.request_target_count, 1);
    assert_eq!(report.unmatched_request_targets, Vec::<String>::new());
}
