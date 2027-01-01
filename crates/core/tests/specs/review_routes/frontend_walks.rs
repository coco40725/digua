//! 功能：MR 審核的路徑
//! 規則：路徑的前端部分包含每一種走到這個請求的走法，不相關的元件不放

use digua_core::graph::CodeGraph;
use digua_core::trace::{PageRoute, trace_page_routes};

use crate::fixtures::page_routes::{build_orders_snapshot, find_page};

/// 匯出的路徑只有頁面、工具列、匯出的 hook 和查詢文件，沒有訂單表格和頁尾
#[test]
fn api_path_frontend_part_holds_only_nodes_leading_to_its_request() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let nodes = list_frontend_nodes(
        find_page(&page_routes, "/orders").unwrap(),
        "Mutation.export",
    )
    .unwrap();

    assert_eq!(
        nodes,
        [
            "cs:Mutation.export",
            "ts:EXPORT_MUTATION",
            "ts:OrdersPage",
            "ts:Toolbar",
            "ts:page:/orders",
            "ts:useExport"
        ]
    );
}

/// 表格和工具列用不同 hook 查同一份訂單，兩個 hook 都在路徑上
#[test]
fn request_reached_by_two_branches_keeps_both_branches() {
    let page_routes = trace_page_routes(&CodeGraph::new(&build_orders_snapshot()));
    let nodes =
        list_frontend_nodes(find_page(&page_routes, "/orders").unwrap(), "Query.orders").unwrap();

    assert!(nodes.contains(&"ts:useOrders".to_owned()));
    assert!(nodes.contains(&"ts:useOrderCount".to_owned()));
}

fn list_frontend_nodes(page_route: &PageRoute, api_route: &str) -> Option<Vec<String>> {
    let api_path = page_route
        .api_paths
        .iter()
        .find(|api_path| api_path.route == api_route)?;
    let mut nodes: Vec<String> = api_path
        .frontend_edges
        .iter()
        .flat_map(|edge| [edge.from.clone(), edge.to.clone()])
        .collect();

    nodes.sort();
    nodes.dedup();

    Some(nodes)
}
