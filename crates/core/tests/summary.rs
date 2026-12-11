mod support;

use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::summary::render_summary;
use digua_core::trace::trace_impact;
use digua_core::ui_language::UiLanguage;
use digua_core::view::{ReportExtensions, build_view_data};
use support::{build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash};

fn render_view_summary((base, head): (&Snapshot, &Snapshot), language: UiLanguage) -> String {
    let report = trace_impact(base, head);
    let view_data = build_view_data(&report, (base, head), ReportExtensions::default());

    render_summary(&view_data, language)
}

fn render_changed_method(edges: Vec<digua_core::schema::Edge>) -> String {
    let symbols = vec![
        build_entrypoint(
            "cs:Shop:M:Shop.OrderController.Put(System.Int32)",
            "PUT /orders",
        ),
        build_symbol("cs:Shop:M:Shop.OrderService.Update(System.Int32)", "old"),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

    let head = build_snapshot(head_symbols, edges);

    render_view_summary((&base, &head), UiLanguage::Chinese)
}

#[test]
fn reached_entrypoint_is_listed_with_its_path() {
    let edge = build_edge(
        "cs:Shop:M:Shop.OrderController.Put(System.Int32)",
        "cs:Shop:M:Shop.OrderService.Update(System.Int32)",
        EdgeKind::Calls,
    );
    let summary = render_changed_method(vec![edge]);

    assert!(
        summary.contains("`PUT /orders`：Shop.OrderController.Put → Shop.OrderService.Update"),
        "{summary}"
    );
    assert!(!summary.contains("追不到入口的改動"), "{summary}");
}

#[test]
fn route_containing_asterisks_is_rendered_as_code() {
    let entrypoint = build_entrypoint(
        "cs:Shop:M:Shop.ProxyController.Proxy",
        "GET /manual/{**path}",
    );
    let base = build_snapshot(vec![entrypoint.clone()], Vec::new());
    let head = build_snapshot(vec![replace_body_hash(&entrypoint, "new")], Vec::new());
    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(summary.contains("- `GET /manual/{**path}`："), "{summary}");
}

#[test]
fn change_without_entrypoint_is_listed_as_unreached() {
    let summary = render_changed_method(Vec::new());

    assert!(summary.contains("## 追不到入口的改動（1）"), "{summary}");
    assert!(
        summary.contains("- `Shop.OrderService.Update`"),
        "{summary}"
    );
}

#[test]
fn touched_tables_are_listed_for_the_change_and_the_report() {
    let symbols = vec![build_symbol(
        "cs:Shop:M:Shop.OrderService.Update(System.Int32)",
        "old",
    )];
    let mut base = build_snapshot(symbols.clone(), Vec::new());

    base.db_access = vec![support::build_db_access(
        "cs:Shop:M:Shop.OrderService.Update(System.Int32)",
        "UPDATE shop.orders SET total = 0",
    )];

    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&symbols[0], "new");

    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary
            .contains("## 這次會碰到的表（1）\n\n**會寫入的表（1）**\n\n- `shop.orders`（UPDATE）"),
        "{summary}"
    );
    assert!(
        summary.contains("| `Shop.OrderService.Update` | 內容修改 | — | `shop.orders`（UPDATE） |"),
        "{summary}"
    );
}

#[test]
fn entrypoints_are_grouped_by_kind_and_paths_are_collapsed() {
    let symbols = vec![
        support::build_typed_entrypoint("Controller.Put", "PUT /orders", EntrypointKind::Http),
        support::build_typed_entrypoint(
            "OrderType.order",
            "OrderType.order",
            EntrypointKind::Graphql,
        ),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![
        build_edge("Controller.Put", "Service.Update", EdgeKind::Calls),
        build_edge("OrderType.order", "Service.Update", EdgeKind::Calls),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let changed_service = replace_body_hash(&symbols[2], "new");
    let head = build_snapshot(
        vec![symbols[0].clone(), symbols[1].clone(), changed_service],
        edges,
    );
    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("| `Service.Update` | 內容修改 | HTTP 1、GraphQL 1 | — |"),
        "{summary}"
    );
    assert!(
        summary.contains("- HTTP（1）：`PUT /orders`\n- GraphQL（1）：`OrderType.order`"),
        "{summary}"
    );
    assert!(
        summary.contains("<details><summary>從入口到改動的路徑（2 條）</summary>"),
        "{summary}"
    );
}

#[test]
fn constructor_without_callers_is_listed_as_framework_created() {
    let constructor = support::build_constructor("Repository..ctor", "old");
    let base = build_snapshot(vec![constructor.clone()], Vec::new());
    let head = build_snapshot(vec![replace_body_hash(&constructor, "new")], Vec::new());
    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("## 由框架建立的建構子（1）\n\n- `Repository..ctor`（內容修改）"),
        "{summary}"
    );
    assert!(!summary.contains("追不到入口的改動"), "{summary}");
}

#[test]
fn overview_lists_written_tables_and_counts_read_only_ones() {
    let symbols = vec![build_symbol("Service.Update", "old")];
    let mut base = build_snapshot(symbols.clone(), Vec::new());

    base.db_access = vec![
        support::build_db_access("Service.Update", "UPDATE shop.orders SET total = 0"),
        support::build_db_access("Service.Update", "SELECT name FROM shop.customers"),
        support::build_db_access("Service.Update", "SELECT rate FROM shop.taxes"),
    ];

    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&symbols[0], "new");

    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("| `shop.orders`（UPDATE）、另讀 2 張 |"),
        "{summary}"
    );
    assert!(summary.contains("**只讀取的表（2）**"), "{summary}");
}

#[test]
fn unmatched_frontend_requests_are_listed_in_the_coverage() {
    let entrypoint = build_entrypoint("Controller.Get", "GET /orders");
    let mut base = build_snapshot(vec![entrypoint.clone()], Vec::new());

    base.outbound_requests = vec![digua_core::schema::OutboundRequest {
        from: "loadReports".to_owned(),
        target: digua_core::schema::RequestTarget::Http {
            method: "GET".to_owned(),
            path: "/reports".to_owned(),
        },
        speculative: false,
        evidence: None,
        via: None,
    }];

    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&entrypoint, "new");

    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("前端送出的請求 1 個，1 個對不上後端入口。"),
        "{summary}"
    );
    assert!(summary.contains("- `GET /reports`"), "{summary}");
}

#[test]
fn coverage_has_no_request_line_without_frontend_requests() {
    let summary = render_changed_method(Vec::new());

    assert!(!summary.contains("前端送出的請求"), "{summary}");
}

#[test]
fn page_reached_through_two_backend_entries_is_counted_once() {
    let symbols = vec![
        support::build_typed_entrypoint("route /orders", "/orders", EntrypointKind::Page),
        build_symbol("saveOrder", "same"),
        build_symbol("UPDATE_ORDER", "same"),
        support::build_typed_entrypoint("Controller.Put", "PUT /orders", EntrypointKind::Http),
        support::build_typed_entrypoint(
            "Mutation.updateOrder",
            "Mutation.updateOrder",
            EntrypointKind::Graphql,
        ),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![
        build_edge("route /orders", "saveOrder", EdgeKind::Renders),
        build_edge("route /orders", "UPDATE_ORDER", EdgeKind::Calls),
        build_edge("saveOrder", "Controller.Put", EdgeKind::Requests),
        build_edge("UPDATE_ORDER", "Mutation.updateOrder", EdgeKind::Requests),
        build_edge("Controller.Put", "Service.Update", EdgeKind::Calls),
        build_edge("Mutation.updateOrder", "Service.Update", EdgeKind::Calls),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[5] = replace_body_hash(&head_symbols[5], "new");

    let head = build_snapshot(head_symbols, edges);
    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("| `Service.Update` | 內容修改 | 頁面 1、HTTP 1、GraphQL 1 | — |"),
        "{summary}"
    );
    assert!(summary.contains("- 頁面（1）：`/orders`\n"), "{summary}");
    assert!(
        summary.contains("<details><summary>從入口到改動的路徑（4 條）</summary>"),
        "{summary}"
    );
}

#[test]
fn english_summary_has_no_chinese_left() {
    let symbols = vec![
        support::build_typed_entrypoint("Controller.Put", "PUT /orders", EntrypointKind::Http),
        build_symbol("Service.Update", "old"),
        build_symbol("Service.Unused", "old"),
    ];
    let edges = vec![build_edge(
        "Controller.Put",
        "Service.Update",
        EdgeKind::Calls,
    )];
    let mut base = build_snapshot(symbols.clone(), edges.clone());

    base.db_access = vec![support::build_db_access(
        "Service.Update",
        "UPDATE shop.orders SET total = 0",
    )];

    let mut head = base.clone();

    head.symbols[1] = replace_body_hash(&symbols[1], "new");
    head.symbols[2] = replace_body_hash(&symbols[2], "new");

    let summary = render_view_summary((&base, &head), UiLanguage::English);

    assert!(
        summary.contains("| `Service.Update` | modified | HTTP 1 | `shop.orders` (UPDATE) |"),
        "{summary}"
    );
    assert!(summary.contains("- HTTP (1): `PUT /orders`"), "{summary}");
    assert!(
        summary.contains("## Changes that reach no entry point (1)"),
        "{summary}"
    );
    assert!(!summary.chars().any(is_chinese_text), "{summary}");
}

fn is_chinese_text(character: char) -> bool {
    [
        '\u{3000}'..='\u{303f}',
        '\u{4e00}'..='\u{9fff}',
        '\u{ff00}'..='\u{ffef}',
    ]
    .iter()
    .any(|range| range.contains(&character))
}
