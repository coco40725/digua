use crate::graph::CodeGraph;
use crate::query::{
    SeedLookup, TargetLookup, build_view_graph_index, list_target_nodes, resolve_note_target,
};
use crate::view::ViewData;
use crate::view::feature::{FeatureRequest, FeatureSeed, FeatureView, build_feature_view};

/// 把一個起點字串照筆記目標的規則對到 `ViewData` 的節點；目標存在卻沒有節點時算沒對到。
#[must_use]
pub fn resolve_feature_seed(view: &ViewData, graph: &CodeGraph, target: &str) -> SeedLookup {
    let note_target = match resolve_note_target(graph, target) {
        TargetLookup::Found(note_target) => note_target,
        TargetLookup::Ambiguous(candidates) => return SeedLookup::Ambiguous(candidates),
        TargetLookup::Missing => return SeedLookup::Missing,
    };
    let nodes = list_target_nodes(view, &note_target);

    if nodes.is_empty() {
        return SeedLookup::Missing;
    }

    SeedLookup::Found(FeatureSeed {
        target: target.to_owned(),
        nodes,
    })
}

/// 用存下來的名字和起點字串，對新的 `ViewData` 重算一份功能子圖；
/// 對不到或對到好幾個的起點留在起點清單裡、節點是空的，記進 `coverage.feature.unresolved_seeds`。
#[must_use]
pub fn refresh_feature_view(source: &ViewData, saved: &FeatureView, created_at: &str) -> ViewData {
    let graph = build_view_graph_index(source);
    let seeds = saved
        .seeds
        .iter()
        .map(
            |seed| match resolve_feature_seed(source, &graph, &seed.target) {
                SeedLookup::Found(resolved) => resolved,
                SeedLookup::Ambiguous(_) | SeedLookup::Missing => FeatureSeed {
                    target: seed.target.clone(),
                    nodes: Vec::new(),
                },
            },
        )
        .collect();
    let request = FeatureRequest {
        name: saved.name.clone(),
        created_at: created_at.to_owned(),
        seeds,
    };

    build_feature_view(source, request)
}
