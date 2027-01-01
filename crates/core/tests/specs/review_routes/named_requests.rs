//! 功能：MR 審核的路徑
//! 規則：頁面打的每個 API 請求列成一條路徑，用 API 的名稱命名

use digua_core::graph::CodeGraph;
use digua_core::trace::trace_page_routes;

use crate::fixtures::page_routes::{build_orders_snapshot, find_page};

/// `/orders` 頁面打了兩個 GraphQL 請求，列出 `Mutation.export` 和 `Query.orders` 兩條
#[test]
fn page_route_lists_one_api_path_per_request_named_after_its_root_field() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let orders = find_page(&page_routes, "/orders").unwrap();
    let api_routes: Vec<&str> = orders
        .api_paths
        .iter()
        .map(|api_path| api_path.route.as_str())
        .collect();

    assert_eq!(api_routes, ["Mutation.export", "Query.orders"]);
}

/// 查訂單時順便查客戶，兩個後端欄位都算在 `Query.orders` 這一條裡
#[test]
fn nested_graphql_fields_stay_on_the_api_path_of_their_query() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let orders = find_page(&page_routes, "/orders").unwrap();
    let query = orders
        .api_paths
        .iter()
        .find(|api_path| api_path.route == "Query.orders")
        .unwrap();

    assert_eq!(query.request_id, "ts:ORDERS_QUERY");
    assert_eq!(query.entry_ids, ["cs:Order.customer", "cs:Query.orders"]);
}
