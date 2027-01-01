//! 功能：MR 審核的路徑
//! 規則：hook 用到的 GraphQL 文件標成引用，不標成呼叫

use digua_core::graph::CodeGraph;
use digua_core::trace::{GraphEdgeKind, trace_page_routes};

use crate::fixtures::page_routes::{build_orders_snapshot, find_page};

/// `useOrders` 到訂單查詢文件的線標成引用
#[test]
fn document_constant_a_hook_reads_is_a_references_edge_on_the_api_path() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let orders = find_page(&page_routes, "/orders").unwrap();
    let api_path = orders
        .api_paths
        .iter()
        .find(|api_path| api_path.route == "Query.orders")
        .unwrap();
    let edge_kind = api_path
        .frontend_edges
        .iter()
        .find(|edge| edge.from == "ts:useOrders" && edge.to == "ts:ORDERS_QUERY")
        .map(|edge| edge.kind);

    assert_eq!(edge_kind, Some(GraphEdgeKind::References));
}
