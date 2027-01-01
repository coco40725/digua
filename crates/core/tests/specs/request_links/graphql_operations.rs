//! 功能：前端請求對到後端 API
//! 規則：前端的 GraphQL 查詢接到同名的查詢欄位，變更接到同名的變更欄位

use digua_core::link::link_requests;
use digua_core::schema::{EdgeKind, GraphqlOperation};

use crate::fixtures::link::{build_backend, build_graphql_request, list_linked_targets};

/// 前端查詢 `orders`，只接到 `Query.orders`，不會接到同名的 `Mutation.orders`
#[test]
fn query_root_field_links_to_the_query_resolver_only() {
    let request = build_graphql_request(GraphqlOperation::Query, &["orders"]);

    assert_eq!(list_linked_targets(request), ["Query.orders"]);
}

/// 前端送出 `orders` 變更，只接到 `Mutation.orders`
#[test]
fn mutation_root_field_links_to_the_mutation_resolver() {
    let request = build_graphql_request(GraphqlOperation::Mutation, &["orders"]);

    assert_eq!(list_linked_targets(request), ["Mutation.orders"]);
}

/// 接上的線從寫查詢的那個前端常數出發，種類是請求
#[test]
fn linked_edge_is_a_requests_edge_from_the_frontend_symbol() {
    let request = build_graphql_request(GraphqlOperation::Query, &["orders"]);
    let linked = link_requests(&build_backend(vec![request]));

    assert_eq!(linked.edges[0].kind, EdgeKind::Requests);
    assert_eq!(linked.edges[0].from, "ts:web/queries.ts:DOCUMENT");
}
