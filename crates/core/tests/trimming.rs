mod support;

use std::collections::BTreeSet;

use digua_core::schema::{EdgeKind, Symbol};
use digua_core::trace::trace_impact;
use support::{build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash};

/// 不是規則：計算細節
mod calculations {
    use super::*;

    #[test]
    fn traced_symbols_are_the_changes_and_the_symbols_on_their_paths() {
        let symbols = vec![
            build_entrypoint("Controller.Put", "PUT /orders"),
            build_symbol("Service.Update", "old"),
            build_entrypoint("Controller.Get", "GET /reports"),
            build_symbol("Report.Build", "same"),
        ];
        let edges = vec![
            build_edge("Controller.Put", "Service.Update", EdgeKind::Calls),
            build_edge("Controller.Get", "Report.Build", EdgeKind::Calls),
        ];
        let base = build_snapshot(symbols.clone(), edges.clone());
        let mut head_symbols = symbols;

        head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

        let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

        assert_eq!(
            report.traced_symbols(),
            BTreeSet::from(["Controller.Put".to_owned(), "Service.Update".to_owned()])
        );
    }

    #[test]
    fn traced_symbols_keep_the_callers_drawn_for_a_change_that_reaches_no_entrypoint() {
        let symbols = vec![
            build_symbol("Helper.Format", "old"),
            build_symbol("Helper.Caller", "same"),
            build_entrypoint("Controller.Get", "GET /reports"),
        ];
        let edges = vec![build_edge(
            "Helper.Caller",
            "Helper.Format",
            EdgeKind::Calls,
        )];
        let base = build_snapshot(symbols.clone(), edges.clone());
        let mut head_symbols = symbols;

        head_symbols[0] = replace_body_hash(&head_symbols[0], "new");

        let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

        assert_eq!(
            report.traced_symbols(),
            BTreeSet::from(["Helper.Caller".to_owned(), "Helper.Format".to_owned()])
        );
    }

    #[test]
    fn traced_symbols_keep_changes_and_paths_left_out_of_a_truncated_graph() {
        let callers: Vec<String> = (0..3000)
            .map(|index| format!("a.Caller{index:04}"))
            .collect();
        let mut symbols: Vec<Symbol> = callers.iter().map(|id| build_symbol(id, "same")).collect();
        let mut edges: Vec<_> = callers
            .iter()
            .map(|id| build_edge(id, "z.Change", EdgeKind::Calls))
            .collect();

        symbols.push(build_entrypoint("y.Entry", "GET /orders"));
        symbols.push(build_symbol("z.Change", "old"));
        symbols.push(build_symbol("z.Unreached", "old"));
        edges.push(build_edge("y.Entry", "z.Change", EdgeKind::Calls));

        let base = build_snapshot(symbols.clone(), edges.clone());
        let changed_count = 2;

        for symbol in symbols.iter_mut().rev().take(changed_count) {
            *symbol = replace_body_hash(symbol, "new");
        }

        let report = trace_impact(&base, &build_snapshot(symbols, edges));
        let traced_symbols = report.traced_symbols();

        assert!(report.graph.truncated);
        assert!(traced_symbols.contains("y.Entry"));
        assert!(traced_symbols.contains("z.Change"));
        assert!(traced_symbols.contains("z.Unreached"));
    }
}

/// 不是規則：格式契約
mod formats {
    use super::*;

    #[test]
    fn serialized_changes_leave_out_their_graph_nodes() {
        let symbols = vec![
            build_entrypoint("Controller.Put", "PUT /orders"),
            build_symbol("Service.Update", "old"),
        ];
        let edges = vec![build_edge(
            "Controller.Put",
            "Service.Update",
            EdgeKind::Calls,
        )];
        let base = build_snapshot(symbols.clone(), edges.clone());
        let mut head_symbols = symbols;

        head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

        let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
        let impact_json = serde_json::to_value(&report).unwrap();

        assert_eq!(report.graph.nodes.len(), 2);
        assert!(impact_json["changes"][0].get("nodes").is_none());
        assert_eq!(impact_json["changes"][0]["id"], "Service.Update");
    }
}
