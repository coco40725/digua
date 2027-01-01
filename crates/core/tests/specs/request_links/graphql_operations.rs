//! 功能：前端請求對到後端 API
//! 規則：前端的 GraphQL 查詢、變更、訂閱，各自接到後端同一種、同名的欄位

use digua_core::link::link_requests;
use digua_core::schema::{EdgeKind, EntrypointKind, GraphqlOperation};

use crate::fixtures::link::{build_backend, build_graphql_request, list_linked_targets};
use crate::support::build_typed_entrypoint;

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

/// 前端訂閱 `orders`，只接到 `Subscription.orders`
#[test]
fn subscription_root_field_links_to_the_subscription_resolver() {
    let request = build_graphql_request(GraphqlOperation::Subscription, &["orders"]);
    let mut snapshot = build_backend(vec![request]);

    snapshot.symbols.push(build_typed_entrypoint(
        "Subscription.orders",
        "Subscription.orders",
        EntrypointKind::Graphql,
    ));

    let targets: Vec<String> = link_requests(&snapshot)
        .edges
        .into_iter()
        .map(|edge| edge.to)
        .collect();

    assert_eq!(targets, ["Subscription.orders"]);
}

/// 接上的線從寫查詢的那個前端常數出發，種類是請求
#[test]
fn linked_edge_is_a_requests_edge_from_the_frontend_symbol() {
    let request = build_graphql_request(GraphqlOperation::Query, &["orders"]);
    let linked = link_requests(&build_backend(vec![request]));

    assert_eq!(linked.edges[0].kind, EdgeKind::Requests);
    assert_eq!(linked.edges[0].from, "ts:web/queries.ts:DOCUMENT");
}
