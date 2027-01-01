use digua_core::link::link_requests;
use digua_core::schema::{
    EntrypointKind, GraphqlOperation, OutboundRequest, RequestTarget, Snapshot,
};

use crate::support::{build_snapshot, build_typed_entrypoint};

pub fn build_graphql_request(operation: GraphqlOperation, root_fields: &[&str]) -> OutboundRequest {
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

pub fn build_http_request(method: &str, path: &str) -> OutboundRequest {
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

pub fn build_backend(requests: Vec<OutboundRequest>) -> Snapshot {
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

pub fn list_linked_targets(request: OutboundRequest) -> Vec<String> {
    let linked = link_requests(&build_backend(vec![request]));

    linked.edges.into_iter().map(|edge| edge.to).collect()
}
