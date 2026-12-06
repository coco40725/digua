mod support;

use digua_core::impact::trace_impact;
use digua_core::schema::EdgeKind;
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
