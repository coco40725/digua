//! 功能：MR 審核的路徑
//! 規則：請求只接得到巢狀欄位、接不到 API 的主欄位時，路徑用請求自己的名稱

use digua_core::graph::CodeGraph;
use digua_core::trace::trace_page_routes;

use crate::fixtures::page_routes::{build_orders_snapshot, find_page};

/// 查訂單的請求只接到 `Order.customer`，接不到 `Query.orders`：路徑叫 `ORDERS_QUERY`
#[test]
fn request_without_a_root_field_is_named_after_itself() {
    let mut snapshot = build_orders_snapshot();

    snapshot.edges.retain(|edge| edge.to != "cs:Query.orders");

    for symbol in &mut snapshot.symbols {
        if symbol.id == "ts:ORDERS_QUERY" {
            "ORDERS_QUERY".clone_into(&mut symbol.name);
        }
    }

    let page_routes = trace_page_routes(&CodeGraph::new(&snapshot));
    let api_routes: Vec<&str> = find_page(&page_routes, "/orders")
        .unwrap()
        .api_paths
        .iter()
        .map(|api_path| api_path.route.as_str())
        .collect();

    assert_eq!(api_routes, ["Mutation.export", "ORDERS_QUERY"]);
}
