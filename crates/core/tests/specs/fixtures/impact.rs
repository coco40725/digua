use digua_core::schema::EdgeKind;
use digua_core::trace::trace_impact;

use crate::support::{
    build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash,
};

pub fn trace_backend_change(
    extra_symbols: Vec<digua_core::schema::Symbol>,
    extra_edges: Vec<digua_core::schema::Edge>,
) -> digua_core::trace::ImpactReport {
    let mut symbols = vec![
        build_entrypoint("Controller.Put", "PUT /orders/{id}"),
        build_symbol("Service.Update", "old"),
    ];
    let mut edges = vec![build_edge(
        "Controller.Put",
        "Service.Update",
        EdgeKind::Calls,
    )];

    symbols.extend(extra_symbols);
    edges.extend(extra_edges);

    let mut base = build_snapshot(symbols.clone(), edges.clone());

    base.outbound_requests = vec![digua_core::schema::OutboundRequest {
        from: "saveOrder".to_owned(),
        target: digua_core::schema::RequestTarget::Http {
            method: "PUT".to_owned(),
            path: "/api/orders/*".to_owned(),
        },
        speculative: false,
        evidence: None,
        via: None,
    }];

    let mut head = base.clone();

    head.symbols[1] = replace_body_hash(&head.symbols[1], "new");

    trace_impact(&base, &head)
}
