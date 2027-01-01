//! 功能：追出改動影響到哪裡
//! 規則：影響範圍從頁面、前端元件、後端入口一路連到資料表，寫入資料表的線標成寫入

use digua_core::trace::{GraphEdgeKind, NodeLayer};

use crate::fixtures::graph::{find_layer, trace_service_change};

/// `/orders` 頁面、頁面元件、API、服務和 `orders` 表都在圖上，各自標出屬於哪一層
#[test]
fn graph_spans_from_the_page_to_the_written_table() {
    let report = trace_service_change();
    let layers: Vec<Option<NodeLayer>> = [
        "ts:web/App.tsx:route:/orders",
        "ts:web/OrdersPage.tsx:OrdersPage",
        "cs:Api:Orders.Put",
        "cs:Api:OrderService.Update",
        "table:orders",
    ]
    .iter()
    .map(|id| find_layer(&report, id))
    .collect();

    assert_eq!(
        layers,
        [
            Some(NodeLayer::Page),
            Some(NodeLayer::Frontend),
            Some(NodeLayer::BackendEntry),
            Some(NodeLayer::Backend),
            Some(NodeLayer::Table),
        ]
    );
}

/// 前端元件到 `PUT /orders/{id}` 那條請求線留在圖上
#[test]
fn request_edge_from_the_frontend_is_kept_in_the_graph() {
    let report = trace_service_change();

    assert!(
        report
            .graph
            .edges
            .iter()
            .any(|edge| edge.from == "ts:web/OrdersPage.tsx:OrdersPage"
                && edge.to == "cs:Api:Orders.Put"
                && edge.kind == GraphEdgeKind::Requests)
    );
}

/// 線從送出 `UPDATE` 的方法連到 `orders`，標成寫入
#[test]
fn table_access_is_a_writes_edge_from_the_symbol_sending_the_sql() {
    let report = trace_service_change();
    let table_edges: Vec<(&str, GraphEdgeKind)> = report
        .graph
        .edges
        .iter()
        .filter(|edge| edge.to == "table:orders")
        .map(|edge| (edge.from.as_str(), edge.kind))
        .collect();

    assert_eq!(
        table_edges,
        [("cs:Api:OrderRepository.Save", GraphEdgeKind::Writes)]
    );
}
