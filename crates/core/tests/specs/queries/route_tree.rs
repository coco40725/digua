//! 功能：用指令查報告
//! 規則：查頁面或 API 的網址，列出它打的 API 和後端一路呼叫到哪裡

use digua_core::graph::CodeGraph;
use digua_core::query::{RouteAnswer, find_route};

use crate::fixtures::query::{ORDER_LOAD, ORDER_SAVE, UPDATE_API, build_shop};

/// 查 `/orders/:id/edit`，列出 `PUT /orders/{id}`，後端走得到 `OrderRepository.Save`
#[test]
fn page_route_answers_with_its_apis_and_their_trees() {
    let graph = CodeGraph::new(&build_shop());
    let Some(RouteAnswer::Page { page, trees }) = find_route(&graph, "/orders/:id/edit") else {
        panic!("page route not found");
    };
    let api_routes: Vec<&str> = page
        .api_paths
        .iter()
        .map(|api| api.route.as_str())
        .collect();
    let tree_entries: Vec<&str> = trees.iter().map(|tree| tree.entry_id.as_str()).collect();

    assert_eq!(api_routes, ["PUT /orders/{id}"]);
    assert_eq!(tree_entries, [UPDATE_API]);
    assert!(list_tree_targets(&trees[0]).contains(&ORDER_SAVE.to_owned()));
}

/// 查 `PUT /orders/{id}`，後端走得到 `OrderService.Load`；查不存在的網址沒有結果
#[test]
fn api_route_answers_with_its_backend_tree() {
    let graph = CodeGraph::new(&build_shop());
    let Some(RouteAnswer::Api { tree }) = find_route(&graph, "PUT /orders/{id}") else {
        panic!("api route not found");
    };

    assert_eq!(tree.entry_id, UPDATE_API);
    assert!(list_tree_targets(&tree).contains(&ORDER_LOAD.to_owned()));
    assert_eq!(find_route(&graph, "GET /missing"), None);
}

fn list_tree_targets(answer_tree: &digua_core::trace::BackendTree) -> Vec<String> {
    answer_tree
        .edges
        .iter()
        .map(|edge| edge.to.clone())
        .collect()
}
