//! 功能：文字摘要
//! 規則：摘要列出每個受影響的入口，附上從入口到改動的路徑

use digua_core::schema::{EdgeKind, EntrypointKind};
use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::{render_changed_method, render_view_summary};
use crate::support;
use crate::support::{
    build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash,
};

/// 列出 `PUT /orders`，後面寫 controller 到服務的路徑，不會列進追不到入口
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

/// HTTP 和 GraphQL 入口分開列、各寫數量，兩條路徑收在可展開的區塊裡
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

/// 頁面有兩條路徑走到改動，入口數只算一頁，路徑寫四條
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

/// `GET /manual/{**path}` 寫成程式碼樣式，星號照原樣顯示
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
