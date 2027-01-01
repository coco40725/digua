//! 功能：入口清單和路線
//! 規則：一個頁面路由畫出好幾個元件時，每個元件都算進這一頁

use digua_core::schema::{EdgeKind, Symbol, SymbolKind};

use crate::fixtures::extensions::{
    ORDER_ROUTE, build_located_symbol, build_shop_snapshot, compose_system_map,
};
use crate::support::build_edge;

const ORDER_GATE: &str = "ts:web/src/orders/OrderGate.tsx:OrderGate";

/// `/orders/:id` 同時畫出表單和權限元件，兩個都列在這一頁底下
#[test]
fn page_entrypoint_lists_every_component_the_route_renders() {
    let mut snapshot = build_shop_snapshot();

    snapshot.symbols.push(Symbol {
        kind: SymbolKind::Component,
        ..build_located_symbol(
            ORDER_GATE,
            "OrderGate",
            "web/src/orders/OrderGate.tsx",
            (1, 9),
        )
    });
    snapshot
        .edges
        .push(build_edge(ORDER_ROUTE, ORDER_GATE, EdgeKind::Renders));

    let system_map = compose_system_map(&snapshot).unwrap();
    let page = system_map
        .entrypoints
        .iter()
        .find(|entry| entry.label == "/orders/:id")
        .unwrap();
    let rendered: Vec<&str> = page
        .renders
        .iter()
        .map(|member| member.member.as_str())
        .collect();

    assert_eq!(rendered, ["OrderForm", "OrderGate"]);
}
