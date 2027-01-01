//! 功能：MR 審核的路徑
//! 規則：頁面的路徑碰到另一個頁面就停，不會把別頁的 API 算進來

use digua_core::graph::CodeGraph;
use digua_core::trace::trace_page_routes;

use crate::fixtures::page_routes::{build_orders_snapshot, find_page};

/// `/orders` 底下有 `/orders/archive`，封存的查詢只算在封存頁
#[test]
fn walk_from_a_page_stops_at_another_page_entry() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let archive_routes: Vec<&str> = find_page(&page_routes, "/orders/archive")
        .unwrap()
        .api_paths
        .iter()
        .map(|api_path| api_path.route.as_str())
        .collect();

    assert!(
        !find_page(&page_routes, "/orders")
            .unwrap()
            .api_paths
            .iter()
            .any(|api_path| api_path.route == "Query.archive")
    );
    assert_eq!(archive_routes, ["Query.archive"]);
}
