//! 功能：agent 聚焦
//! 規則：關鍵字搜尋給的候選，都能直接拿來聚焦

use digua_core::query::{
    FocusLookup, build_view_graph_index, list_seed_candidates, resolve_focus_target,
};

use crate::fixtures::feature_seeds::{build_reporting_snapshot, build_view};

/// 搜尋 report 得到的每個候選，都對得到報告裡的東西
#[test]
fn every_candidate_seed_resolves_to_nodes_the_way_focus_targets_do() {
    let view = build_view(&build_reporting_snapshot());
    let graph = build_view_graph_index(&view);
    let found = list_seed_candidates(&view, "report");
    let all_candidates = found
        .symbols
        .candidates
        .iter()
        .chain(&found.entrypoints.candidates)
        .chain(&found.tables.candidates)
        .chain(&found.cards.candidates);

    for candidate in all_candidates {
        let lookup = resolve_focus_target(&view, &graph, &candidate.seed);

        assert!(
            matches!(lookup, FocusLookup::Found(found) if !found.nodes.is_empty()),
            "{}",
            candidate.seed
        );
    }
}
