use std::collections::BTreeSet;

use crate::view::ViewData;
use crate::view::feature::feature_graph::FeatureGraph;
use crate::view::feature::seed_reach::SeedReach;
use crate::view::feature::walk_budget::WalkBudget;
use crate::view::feature::{FeatureDirection, FeatureSubgraph};

/// 功能子圖每個方向最多收幾個起點以外的節點。
pub const FEATURE_NODE_LIMIT: usize = 300;

/// 從起點往下走到資料表和外部服務、往上走到入口（經過後端入口時只沿前端的請求繼續），
/// 交出走到的節點；不在這份 `ViewData` 裡的起點不走，有給 `max_depth` 時每方向最多走該層數。
#[must_use]
pub fn walk_feature_subgraph(
    source: &ViewData,
    seed_nodes: &[String],
    max_depth: Option<usize>,
) -> FeatureSubgraph {
    let graph = FeatureGraph::new(source);
    let known_seeds = list_known_seeds(source, seed_nodes);
    let (up, up_cut_at) = walk_direction(&known_seeds, FeatureDirection::Up, &graph, max_depth);
    let (down, down_cut_at) =
        walk_direction(&known_seeds, FeatureDirection::Down, &graph, max_depth);
    let entrypoints = collect_entrypoints(&up, &graph);
    let cut_at: BTreeSet<String> = up_cut_at.into_iter().chain(down_cut_at).collect();

    FeatureSubgraph {
        nodes: collect_nodes(&up, &down),
        unreached: list_unreached_seeds(&up, &entrypoints),
        entrypoints: entrypoints.into_iter().collect(),
        cut_at: cut_at.into_iter().collect(),
    }
}

fn list_known_seeds(source: &ViewData, seed_nodes: &[String]) -> Vec<String> {
    let known: BTreeSet<&str> = source.nodes.iter().map(|node| node.id.as_str()).collect();
    let seeds: BTreeSet<String> = seed_nodes
        .iter()
        .filter(|node| known.contains(node.as_str()))
        .cloned()
        .collect();

    seeds.into_iter().collect()
}

fn walk_direction(
    seed_nodes: &[String],
    direction: FeatureDirection,
    graph: &FeatureGraph,
    max_depth: Option<usize>,
) -> (Vec<SeedReach>, BTreeSet<String>) {
    let mut budget = WalkBudget::new(FEATURE_NODE_LIMIT, seed_nodes);
    let reaches = seed_nodes
        .iter()
        .map(|seed| SeedReach::walk(seed, direction, graph, &mut budget, max_depth))
        .collect();

    (reaches, budget.cut_at)
}

fn collect_nodes(up: &[SeedReach], down: &[SeedReach]) -> Vec<String> {
    let nodes: BTreeSet<String> = up
        .iter()
        .chain(down)
        .flat_map(|seed_reach| seed_reach.reached.iter().cloned())
        .collect();

    nodes.into_iter().collect()
}

fn collect_entrypoints(up: &[SeedReach], graph: &FeatureGraph) -> BTreeSet<String> {
    up.iter()
        .flat_map(|seed_reach| seed_reach.reached.iter())
        .filter(|id| graph.is_entrypoint(id))
        .cloned()
        .collect()
}

fn list_unreached_seeds(up: &[SeedReach], entrypoints: &BTreeSet<String>) -> Vec<String> {
    up.iter()
        .filter(|seed_reach| !seed_reach.reached.iter().any(|id| entrypoints.contains(id)))
        .map(|seed_reach| seed_reach.seed.clone())
        .collect()
}
