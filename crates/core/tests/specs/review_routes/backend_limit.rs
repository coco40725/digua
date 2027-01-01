//! 功能：MR 審核的路徑
//! 規則：後端部分超過 400 個方法就停下來，並記下沒走完

use digua_core::graph::CodeGraph;
use digua_core::schema::{EdgeKind, EntrypointKind};
use digua_core::trace::trace_backend_trees;

use crate::fixtures::backend_trees::find_tree;
use crate::support::{build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

/// 一個排程連續呼叫 500 層，只留 399 條連線，並標成沒走完
#[test]
fn backend_tree_stops_at_the_symbol_limit_and_says_so() {
    let mut symbols = vec![build_typed_entrypoint(
        "cs:Job.Run",
        "Job",
        EntrypointKind::Job,
    )];
    let mut edges = Vec::new();
    let mut previous = "cs:Job.Run".to_owned();

    for index in 0..500 {
        let current = format!("cs:Step{index}");

        symbols.push(build_symbol(&current, "hash"));
        edges.push(build_edge(&previous, &current, EdgeKind::Calls));
        previous = current;
    }

    let trees = trace_backend_trees(&CodeGraph::new(&build_snapshot(symbols, edges)));
    let tree = find_tree(&trees, "cs:Job.Run").unwrap();

    assert!(tree.truncated);
    assert_eq!(tree.edges.len(), 399);
}
