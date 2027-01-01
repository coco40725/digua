#[allow(dead_code, reason = "這個檔只用到其中幾個 helper")]
#[path = "specs/fixtures/graph.rs"]
mod fixtures;
mod support;

use digua_core::schema::{EdgeKind, EntrypointKind};
use digua_core::trace::{NodeLayer, trace_impact};
use fixtures::{find_layer, trace_service_change};
use support::{
    build_edge, build_snapshot, build_symbol, build_typed_entrypoint, replace_body_hash,
};

/// 不是規則：計算細節
mod calculations {
    use super::*;

    #[test]
    fn callee_that_reaches_no_table_is_left_out() {
        let report = trace_service_change();

        assert_eq!(find_layer(&report, "cs:Api:AuditLog.Write"), None);
        assert_eq!(
            find_layer(&report, "cs:Api:OrderRepository.Save"),
            Some(NodeLayer::Backend)
        );
    }

    #[test]
    fn changed_node_is_marked_and_listed_by_its_change() {
        let report = trace_service_change();
        let changed: Vec<&str> = report
            .graph
            .nodes
            .iter()
            .filter(|node| node.change.is_some())
            .map(|node| node.id.as_str())
            .collect();

        assert_eq!(changed, ["cs:Api:OrderService.Update"]);
        assert!(
            report.changes[0]
                .nodes
                .contains(&"ts:web/App.tsx:route:/orders".to_owned())
        );
    }
}

/// 不是規則：結構防線
mod structure {
    use super::*;

    #[test]
    fn edges_only_join_nodes_that_are_in_the_graph() {
        let mut report_input_symbols = vec![
            build_typed_entrypoint("cs:Api:Orders.Get", "GET /orders", EntrypointKind::Http),
            build_symbol("cs:Api:OrderLoader.LoadBatch", "old"),
        ];
        let edges = vec![
            build_edge(
                "cs:Api:Orders.Get",
                "cs:Library:BatchLoader.Load",
                EdgeKind::Calls,
            ),
            build_edge(
                "cs:Library:BatchLoader.Load",
                "cs:Api:OrderLoader.LoadBatch",
                EdgeKind::Overrides,
            ),
        ];
        let base = build_snapshot(report_input_symbols.clone(), edges.clone());

        report_input_symbols[1] = replace_body_hash(&report_input_symbols[1], "new");

        let report = trace_impact(&base, &build_snapshot(report_input_symbols, edges));
        let node_ids: Vec<&str> = report
            .graph
            .nodes
            .iter()
            .map(|node| node.id.as_str())
            .collect();
        let dangling_edges = report
            .graph
            .edges
            .iter()
            .filter(|edge| {
                !node_ids.contains(&edge.from.as_str()) || !node_ids.contains(&edge.to.as_str())
            })
            .count();

        assert_eq!(dangling_edges, 0);
    }
}
