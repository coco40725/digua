mod support;

use digua_core::schema::{Edge, EdgeKind, EdgeResolution};
use digua_core::trace::trace_impact;
use support::{build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash};

#[test]
fn change_behind_an_interface_reaches_the_entrypoint() {
    let symbols = vec![
        build_entrypoint("Controller.Put", "PUT /campaign"),
        build_symbol("IService.Update", "interface"),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![
        build_edge("Controller.Put", "IService.Update", EdgeKind::Calls),
        build_edge("IService.Update", "Service.Update", EdgeKind::Implements),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[2] = replace_body_hash(&head_symbols[2], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
    let reached = &report.changes[0].entrypoints;

    assert_eq!(reached.len(), 1);
    assert_eq!(
        reached[0].path,
        ["Controller.Put", "IService.Update", "Service.Update"]
    );
}

#[test]
fn change_in_an_object_literal_implementation_reaches_the_entrypoint() {
    let symbols = vec![
        build_entrypoint("Page.render", "/forms"),
        build_symbol("createPort", "old"),
    ];
    let edges = vec![
        build_edge("Page.render", "SyncPort.save", EdgeKind::Calls),
        Edge {
            resolution: EdgeResolution::Structural,
            ..build_edge("SyncPort.save", "createPort", EdgeKind::Implements)
        },
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

    assert_eq!(
        report.changes[0].entrypoints[0].path,
        ["Page.render", "SyncPort.save", "createPort"]
    );
}

#[test]
fn entrypoint_not_calling_the_change_is_not_reported() {
    let symbols = vec![
        build_entrypoint("Controller.Put", "PUT /campaign"),
        build_entrypoint("Controller.Get", "GET /campaign"),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![build_edge(
        "Controller.Put",
        "Service.Update",
        EdgeKind::Calls,
    )];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[2] = replace_body_hash(&head_symbols[2], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
    let routes: Vec<&str> = report.changes[0]
        .entrypoints
        .iter()
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();

    assert_eq!(routes, ["PUT /campaign"]);
}

#[test]
fn change_without_entrypoint_is_unreached_even_with_recursion() {
    let symbols = vec![
        build_symbol("Parser.Read", "old"),
        build_symbol("Parser.Next", "same"),
    ];
    let edges = vec![
        build_edge("Parser.Read", "Parser.Next", EdgeKind::Calls),
        build_edge("Parser.Next", "Parser.Read", EdgeKind::Calls),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[0] = replace_body_hash(&head_symbols[0], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

    assert_eq!(report.unreached, ["Parser.Read"]);
}

#[test]
fn changed_entrypoint_reports_itself() {
    let base = build_snapshot(
        vec![build_entrypoint("Controller.Put", "PUT /campaign")],
        Vec::new(),
    );
    let mut head_symbol = build_entrypoint("Controller.Put", "PUT /campaign");

    head_symbol = replace_body_hash(&head_symbol, "changed");

    let report = trace_impact(&base, &build_snapshot(vec![head_symbol], Vec::new()));

    assert_eq!(report.changes[0].entrypoints[0].path, ["Controller.Put"]);
}

fn build_requesting_page(request_path: &str) -> Vec<digua_core::schema::Symbol> {
    vec![
        support::build_typed_entrypoint(
            "route /orders",
            "/orders",
            digua_core::schema::EntrypointKind::Page,
        ),
        build_symbol(request_path, "same"),
    ]
}

fn trace_backend_change(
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

#[test]
fn backend_change_reaches_the_frontend_page_through_a_request() {
    let report = trace_backend_change(
        build_requesting_page("saveOrder"),
        vec![build_edge("route /orders", "saveOrder", EdgeKind::Renders)],
    );
    let paths: Vec<&Vec<String>> = report.changes[0]
        .entrypoints
        .iter()
        .map(|entrypoint| &entrypoint.path)
        .collect();

    assert_eq!(
        paths,
        [
            &vec!["Controller.Put".to_owned(), "Service.Update".to_owned()],
            &vec![
                "route /orders".to_owned(),
                "saveOrder".to_owned(),
                "Controller.Put".to_owned(),
                "Service.Update".to_owned()
            ],
        ]
    );
}

#[test]
fn reached_entrypoint_is_passed_only_through_requests() {
    let report = trace_backend_change(
        vec![
            build_symbol("saveOrder", "same"),
            build_entrypoint("Batch.Run", "POST /batch"),
        ],
        vec![build_edge("Batch.Run", "Controller.Put", EdgeKind::Calls)],
    );
    let routes: Vec<&str> = report.changes[0]
        .entrypoints
        .iter()
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();

    assert_eq!(routes, ["PUT /orders/{id}"]);
}

#[test]
fn report_counts_frontend_request_targets() {
    let report = trace_backend_change(Vec::new(), Vec::new());

    assert_eq!(report.request_target_count, 1);
    assert_eq!(report.unmatched_request_targets, Vec::<String>::new());
}

fn trace_page_reaching_two_backend_entries() -> digua_core::trace::ImpactReport {
    let symbols = vec![
        support::build_typed_entrypoint(
            "route /orders/:id/edit",
            "/orders/:id/edit",
            digua_core::schema::EntrypointKind::Page,
        ),
        build_symbol("saveOrder", "same"),
        build_symbol("useUpdateOrder", "same"),
        build_symbol("UPDATE_ORDER", "same"),
        build_entrypoint("Controller.Put", "PUT /orders/{id}"),
        support::build_typed_entrypoint(
            "Mutation.updateOrder",
            "Mutation.updateOrder",
            digua_core::schema::EntrypointKind::Graphql,
        ),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![
        build_edge("route /orders/:id/edit", "saveOrder", EdgeKind::Renders),
        build_edge(
            "route /orders/:id/edit",
            "useUpdateOrder",
            EdgeKind::Renders,
        ),
        build_edge("useUpdateOrder", "UPDATE_ORDER", EdgeKind::Calls),
        build_edge("saveOrder", "Controller.Put", EdgeKind::Requests),
        build_edge("UPDATE_ORDER", "Mutation.updateOrder", EdgeKind::Requests),
        build_edge("Controller.Put", "Service.Update", EdgeKind::Calls),
        build_edge("Mutation.updateOrder", "Service.Update", EdgeKind::Calls),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[6] = replace_body_hash(&head_symbols[6], "new");

    trace_impact(&base, &build_snapshot(head_symbols, edges))
}

#[test]
fn page_reaching_the_change_through_two_backend_entries_lists_one_path_each() {
    let report = trace_page_reaching_two_backend_entries();
    let page_paths: Vec<Vec<&str>> = report.changes[0]
        .entrypoints
        .iter()
        .filter(|entrypoint| entrypoint.id == "route /orders/:id/edit")
        .map(|entrypoint| entrypoint.path.iter().map(String::as_str).collect())
        .collect();

    assert_eq!(
        page_paths,
        [
            vec![
                "route /orders/:id/edit",
                "saveOrder",
                "Controller.Put",
                "Service.Update"
            ],
            vec![
                "route /orders/:id/edit",
                "useUpdateOrder",
                "UPDATE_ORDER",
                "Mutation.updateOrder",
                "Service.Update"
            ],
        ]
    );
}

#[test]
fn backend_entries_keep_one_shortest_path_when_a_page_has_several() {
    let report = trace_page_reaching_two_backend_entries();
    let backend_ids: Vec<&str> = report.changes[0]
        .entrypoints
        .iter()
        .filter(|entrypoint| entrypoint.id != "route /orders/:id/edit")
        .map(|entrypoint| entrypoint.id.as_str())
        .collect();

    assert_eq!(backend_ids, ["Controller.Put", "Mutation.updateOrder"]);
}

#[test]
fn frontend_only_change_keeps_one_path_per_page() {
    let symbols = vec![
        support::build_typed_entrypoint(
            "route /orders",
            "/orders",
            digua_core::schema::EntrypointKind::Page,
        ),
        build_symbol("OrderList", "same"),
        build_symbol("formatTotal", "old"),
    ];
    let edges = vec![
        build_edge("route /orders", "OrderList", EdgeKind::Renders),
        build_edge("route /orders", "formatTotal", EdgeKind::Calls),
        build_edge("OrderList", "formatTotal", EdgeKind::Calls),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[2] = replace_body_hash(&head_symbols[2], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
    let paths: Vec<&Vec<String>> = report.changes[0]
        .entrypoints
        .iter()
        .map(|entrypoint| &entrypoint.path)
        .collect();

    assert_eq!(
        paths,
        [&vec!["route /orders".to_owned(), "formatTotal".to_owned()]]
    );
}

#[test]
fn page_keeps_only_its_five_shortest_paths_through_backend_entries() {
    let entry_ids = ["Api.A", "Api.B", "Api.C", "Api.D", "Api.E", "Api.F"];
    let mut symbols = vec![
        support::build_typed_entrypoint(
            "route /orders",
            "/orders",
            digua_core::schema::EntrypointKind::Page,
        ),
        build_symbol("OrderForm", "same"),
        build_symbol("Service.Update", "old"),
    ];
    let mut edges = vec![
        build_edge("route /orders", "OrderForm", EdgeKind::Renders),
        build_edge("OrderForm", "request Api.A", EdgeKind::Calls),
    ];

    for entry_id in entry_ids {
        let request_id = format!("request {entry_id}");

        symbols.push(build_entrypoint(entry_id, entry_id));
        symbols.push(build_symbol(&request_id, "same"));
        edges.push(build_edge(&request_id, entry_id, EdgeKind::Requests));
        edges.push(build_edge(entry_id, "Service.Update", EdgeKind::Calls));
    }

    for entry_id in &entry_ids[1..] {
        edges.push(build_edge(
            "route /orders",
            &format!("request {entry_id}"),
            EdgeKind::Calls,
        ));
    }

    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[2] = replace_body_hash(&head_symbols[2], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
    let page_entries: Vec<&str> = report.changes[0]
        .entrypoints
        .iter()
        .filter(|entrypoint| entrypoint.id == "route /orders")
        .map(|entrypoint| entrypoint.path[2].as_str())
        .collect();

    assert_eq!(page_entries, ["Api.B", "Api.C", "Api.D", "Api.E", "Api.F"]);
}
