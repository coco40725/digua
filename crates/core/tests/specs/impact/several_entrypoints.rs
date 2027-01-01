//! 功能：追出改動影響到哪裡
//! 規則：頁面經過幾個後端入口走到改動，就列幾條路徑，最多列最短的五條

use digua_core::schema::EdgeKind;
use digua_core::trace::trace_impact;

use crate::support;
use crate::support::{
    build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash,
};

/// 編輯頁分別用 HTTP 和 GraphQL 打到同一個改動，列出兩條路徑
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

/// 一頁經過六個 API 走到改動，最長的那條不列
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

/// 頁面有兩種走法到前端的改動，只列最短的一條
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

/// 頁面有兩條路徑時，兩個後端入口仍然各列一條
#[test]
fn backend_entries_are_all_kept_when_a_page_has_two_paths() {
    let report = trace_page_reaching_two_backend_entries();
    let backend_ids: Vec<&str> = report.changes[0]
        .entrypoints
        .iter()
        .filter(|entrypoint| entrypoint.id != "route /orders/:id/edit")
        .map(|entrypoint| entrypoint.id.as_str())
        .collect();

    assert_eq!(backend_ids, ["Controller.Put", "Mutation.updateOrder"]);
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
