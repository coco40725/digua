//! 不是規則：計算細節

#[allow(dead_code, reason = "這個檔只用到其中幾個 helper")]
#[path = "specs/fixtures/touched_paths.rs"]
mod fixtures;
mod support;

use fixtures::trace_changes;

#[test]
fn report_carries_every_page_route_but_only_the_touched_backend_trees() {
    let report = trace_changes(&["cs:Cleanup.Run"]);
    let page_routes: Vec<&str> = report
        .page_routes
        .iter()
        .map(|page_route| page_route.route.as_str())
        .collect();
    let tree_entries: Vec<&str> = report
        .backend_trees
        .iter()
        .map(|tree| tree.entry_id.as_str())
        .collect();

    assert_eq!(page_routes, ["/dashboard", "/orders"]);
    assert_eq!(tree_entries, ["cs:Job.Cleanup"]);
}

#[test]
fn graph_carries_every_node_of_a_touched_path_not_only_those_above_and_below_the_change() {
    let report = trace_changes(&["cs:OrderService.Load"]);
    let node_ids: Vec<&str> = report
        .graph
        .nodes
        .iter()
        .map(|node| node.id.as_str())
        .collect();

    assert!(node_ids.contains(&"cs:OrderMapper.Map"));
    assert!(node_ids.contains(&"table:customers"));
    assert!(!node_ids.contains(&"cs:Cleanup.Run"));
}
