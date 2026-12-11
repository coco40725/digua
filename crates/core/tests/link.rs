mod support;

use digua_core::link::link_requests;
use digua_core::merge::merge_snapshots;
use digua_core::schema::{
    EdgeKind, EntrypointKind, ExternalCall, ExternalCallKind, GraphqlField, GraphqlOperation,
    OutboundRequest, RequestTarget, Snapshot,
};
use support::{build_snapshot, build_typed_entrypoint};

fn build_graphql_request(operation: GraphqlOperation, root_fields: &[&str]) -> OutboundRequest {
    OutboundRequest {
        from: "ts:web/queries.ts:DOCUMENT".to_owned(),
        target: RequestTarget::Graphql {
            operation,
            root_fields: root_fields
                .iter()
                .map(|field| (*field).to_owned())
                .collect(),
            nested_fields: Vec::new(),
        },
        speculative: false,
        evidence: None,
        via: None,
    }
}

fn build_http_request(method: &str, path: &str) -> OutboundRequest {
    OutboundRequest {
        from: "ts:web/api.ts:send".to_owned(),
        target: RequestTarget::Http {
            method: method.to_owned(),
            path: path.to_owned(),
        },
        speculative: false,
        evidence: None,
        via: None,
    }
}

fn build_backend(requests: Vec<OutboundRequest>) -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint("Query.orders", "Query.orders", EntrypointKind::Graphql),
        build_typed_entrypoint(
            "Mutation.orders",
            "Mutation.orders",
            EntrypointKind::Graphql,
        ),
        build_typed_entrypoint("Orders.Put", "PUT /orders/{id}", EntrypointKind::Http),
        build_typed_entrypoint("Files.Get", "GET /files/{**path}", EntrypointKind::Http),
        build_typed_entrypoint("Orders.Any", "ANY /legacy", EntrypointKind::Http),
        build_typed_entrypoint("Spa.Fallback", "GET /{**path}", EntrypointKind::Http),
        build_typed_entrypoint(
            "OrderLine.discount",
            "OrderLine.discount",
            EntrypointKind::Graphql,
        ),
    ];
    let mut snapshot = build_snapshot(symbols, Vec::new());

    snapshot.outbound_requests = requests;

    snapshot
}

fn list_linked_targets(request: OutboundRequest) -> Vec<String> {
    let linked = link_requests(&build_backend(vec![request]));

    linked.edges.into_iter().map(|edge| edge.to).collect()
}

#[test]
fn query_root_field_links_to_the_query_resolver_only() {
    let request = build_graphql_request(GraphqlOperation::Query, &["orders"]);

    assert_eq!(list_linked_targets(request), ["Query.orders"]);
}

#[test]
fn mutation_root_field_links_to_the_mutation_resolver() {
    let request = build_graphql_request(GraphqlOperation::Mutation, &["orders"]);

    assert_eq!(list_linked_targets(request), ["Mutation.orders"]);
}

#[test]
fn linked_edge_is_a_requests_edge_from_the_frontend_symbol() {
    let request = build_graphql_request(GraphqlOperation::Query, &["orders"]);
    let linked = link_requests(&build_backend(vec![request]));

    assert_eq!(linked.edges[0].kind, EdgeKind::Requests);
    assert_eq!(linked.edges[0].from, "ts:web/queries.ts:DOCUMENT");
}

#[test]
fn wildcard_segment_matches_a_route_parameter() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/orders/*")),
        ["Orders.Put"]
    );
}

#[test]
fn literal_segment_matches_a_route_parameter() {
    assert_eq!(
        list_linked_targets(build_http_request("put", "/Orders/42")),
        ["Orders.Put"]
    );
}

#[test]
fn different_method_does_not_link() {
    assert_eq!(
        list_linked_targets(build_http_request("DELETE", "/orders/*")),
        Vec::<String>::new()
    );
}

#[test]
fn one_extra_frontend_prefix_is_allowed() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/api/orders/*")),
        ["Orders.Put"]
    );
}

#[test]
fn two_extra_frontend_prefixes_are_not_allowed() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/api/v2/orders/*")),
        Vec::<String>::new()
    );
}

#[test]
fn unknown_base_url_may_hide_a_prefix() {
    assert_eq!(
        list_linked_targets(build_http_request("PUT", "/*/api/orders/*")),
        ["Orders.Put"]
    );
}

#[test]
fn catch_all_parameter_matches_any_remaining_segments() {
    assert_eq!(
        list_linked_targets(build_http_request("GET", "/files/a/b/c.txt")),
        ["Files.Get"]
    );
}

#[test]
fn root_catch_all_route_does_not_swallow_every_request() {
    assert_eq!(
        list_linked_targets(build_http_request("GET", "/reports")),
        Vec::<String>::new()
    );
}

#[test]
fn route_without_a_verb_accepts_any_method() {
    assert_eq!(
        list_linked_targets(build_http_request("POST", "/legacy")),
        ["Orders.Any"]
    );
}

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

#[test]
fn merged_snapshot_keeps_both_extractors_content() {
    let mut frontend = build_snapshot(Vec::new(), Vec::new());

    frontend.extractor.id = "typescript-compiler".to_owned();
    frontend.outbound_requests = vec![build_http_request("GET", "/reports")];

    let mut backend = build_backend(Vec::new());

    backend.database_kinds = vec!["mysql".to_owned()];

    let merged = merge_snapshots("abc", vec![backend, frontend]);

    assert_eq!(merged.revision, "abc");
    assert_eq!(merged.database_kinds, ["mysql"]);
    assert_eq!(merged.extractor.id, "test+typescript-compiler");
    assert_eq!(merged.symbols.len(), 7);
    assert_eq!(merged.outbound_requests.len(), 1);
}

#[test]
fn nested_field_links_to_a_resolver_of_that_field_on_a_non_root_type() {
    let mut request = build_graphql_request(GraphqlOperation::Query, &["orders"]);

    if let RequestTarget::Graphql { nested_fields, .. } = &mut request.target {
        nested_fields.push("orders.lines.discount".to_owned());
        nested_fields.push("orders.lines.id".to_owned());
    }

    assert_eq!(
        list_linked_targets(request),
        ["Query.orders", "OrderLine.discount"]
    );
}

#[test]
fn nested_field_does_not_link_to_a_root_field_of_the_same_name() {
    let mut request = build_graphql_request(GraphqlOperation::Query, &["customers"]);

    if let RequestTarget::Graphql { nested_fields, .. } = &mut request.target {
        nested_fields.push("customers.orders".to_owned());
    }

    assert_eq!(list_linked_targets(request), Vec::<String>::new());
}

#[test]
fn request_to_the_graphql_endpoint_is_neither_linked_nor_counted() {
    let linked = link_requests(&build_backend(vec![build_http_request(
        "POST",
        "/api/graphql",
    )]));

    assert_eq!(linked.target_count, 0);
    assert_eq!(linked.unmatched_targets, Vec::<String>::new());
}

#[test]
fn speculative_request_that_matches_nothing_is_not_counted() {
    let mut speculative = build_http_request("POST", "/reports");
    let certain = build_http_request("POST", "/exports");

    speculative.speculative = true;

    let linked = link_requests(&build_backend(vec![speculative, certain]));

    assert_eq!(linked.target_count, 1);
    assert_eq!(linked.unmatched_targets, ["POST /exports"]);
}

#[test]
fn speculative_request_that_matches_is_linked() {
    let mut request = build_http_request("PUT", "/orders/*");

    request.speculative = true;

    assert_eq!(list_linked_targets(request), ["Orders.Put"]);
}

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

fn build_typed_backend(request: OutboundRequest) -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint(
            "Query.shipments",
            "Query.shipments",
            EntrypointKind::Graphql,
        ),
        build_typed_entrypoint("Carrier.label", "Carrier.label", EntrypointKind::Graphql),
        build_typed_entrypoint("Order.label", "Order.label", EntrypointKind::Graphql),
        build_typed_entrypoint("Parcel.label", "Parcel.label", EntrypointKind::Graphql),
    ];
    let mut snapshot = build_snapshot(symbols, Vec::new());

    snapshot.outbound_requests = vec![request];
    snapshot.graphql_fields = [
        ("Query", "shipments", "Shipment"),
        ("Shipment", "carrier", "Carrier"),
        ("Shipment", "parcels", "Parcel"),
    ]
    .into_iter()
    .map(|(owner, name, returns)| GraphqlField {
        owner: owner.to_owned(),
        name: name.to_owned(),
        returns: returns.to_owned(),
    })
    .collect();

    snapshot
}

fn build_shipments_request(nested_fields: &[&str]) -> OutboundRequest {
    let mut request = build_graphql_request(GraphqlOperation::Query, &["shipments"]);

    if let RequestTarget::Graphql {
        nested_fields: fields,
        ..
    } = &mut request.target
    {
        fields.extend(nested_fields.iter().map(|field| (*field).to_owned()));
    }

    request
}

fn list_typed_targets(nested_fields: &[&str]) -> Vec<String> {
    let request = build_shipments_request(nested_fields);
    let linked = link_requests(&build_typed_backend(request));

    linked.edges.into_iter().map(|edge| edge.to).collect()
}

#[test]
fn nested_field_follows_field_types_and_skips_same_named_resolvers_on_other_types() {
    assert_eq!(
        list_typed_targets(&["shipments.carrier", "shipments.carrier.label"]),
        ["Query.shipments", "Carrier.label"]
    );
}

#[test]
fn nested_field_under_a_list_field_uses_the_element_type() {
    assert_eq!(
        list_typed_targets(&["shipments.parcels", "shipments.parcels.label"]),
        ["Query.shipments", "Parcel.label"]
    );
}

#[test]
fn nested_field_under_a_field_missing_from_the_type_table_falls_back_to_the_name() {
    assert_eq!(
        list_typed_targets(&["shipments.insurer", "shipments.insurer.label"]),
        [
            "Query.shipments",
            "Carrier.label",
            "Order.label",
            "Parcel.label"
        ]
    );
}
