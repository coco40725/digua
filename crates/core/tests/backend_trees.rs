//! 不是規則：計算細節

mod support;

use digua_core::graph::CodeGraph;
use digua_core::schema::EntrypointKind;
use digua_core::trace::trace_backend_trees;
use support::{build_snapshot, build_typed_entrypoint};

#[test]
fn page_entries_get_no_backend_tree() {
    let symbols = vec![
        build_typed_entrypoint("ts:page:/orders", "/orders", EntrypointKind::Page),
        build_typed_entrypoint("cs:Query.orders", "Query.orders", EntrypointKind::Graphql),
    ];
    let trees = trace_backend_trees(&CodeGraph::new(&build_snapshot(symbols, Vec::new())));
    let entry_ids: Vec<&str> = trees.iter().map(|tree| tree.entry_id.as_str()).collect();

    assert_eq!(entry_ids, ["cs:Query.orders"]);
}
