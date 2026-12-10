use std::collections::{BTreeMap, BTreeSet};

use crate::schema::{ExternalCall, SchemaTable};
use crate::trace::{NodeLayer, TABLE_ID_PREFIX};
use crate::view::feature::feature_graph::FeatureGraph;
use crate::view::feature::seed_reach::SeedReach;
use crate::view::feature::walk_budget::WalkBudget;
use crate::view::feature::{
    FeatureCoverage, FeatureDirection, FeatureMember, FeaturePath, FeatureRequest, FeatureView,
};
use crate::view::review::ReviewView;
use crate::view::{ColumnAccess, Coverage, EXTERNAL_ID_PREFIX, ViewData, ViewKind, ViewNode};

/// 功能子圖每個方向最多收幾個起點以外的節點。
pub const FEATURE_NODE_LIMIT: usize = 300;
/// 功能子圖最多列幾條入口到起點、起點到終點的路徑。
pub const FEATURE_PATH_LIMIT: usize = 300;

struct FeatureReach {
    up: Vec<SeedReach>,
    down: Vec<SeedReach>,
    cut_at: BTreeSet<String>,
}

/// 從起點往下走到資料表和外部服務、往上走到入口（經過後端入口時只沿前端的請求繼續），
/// 組出只含這些節點和它們之間的邊的 `ViewData`。
#[must_use]
pub fn build_feature_view(source: &ViewData, request: FeatureRequest) -> ViewData {
    let graph = FeatureGraph::new(source);
    let seed_nodes = list_seed_nodes(source, &request);
    let reach = walk_feature(&seed_nodes, &graph);
    let member_ids = collect_member_ids(&reach);
    let entrypoints = collect_ends(&reach.up, |id| graph.is_entrypoint(id));
    let resource_ids = list_resource_ids(source);
    let resources = collect_ends(&reach.down, |id| resource_ids.contains(id));
    let (paths, omitted_paths) = collect_paths(&reach, (&entrypoints, &resources));
    let coverage = Coverage {
        unreached: list_unreached_seeds(&reach.up, &entrypoints),
        feature: Some(FeatureCoverage {
            node_limit: FEATURE_NODE_LIMIT,
            cut_at: reach.cut_at.iter().cloned().collect(),
            path_limit: FEATURE_PATH_LIMIT,
            omitted_paths,
            unresolved_seeds: list_unresolved_seeds(source, &request),
        }),
        ..source.coverage.clone()
    };
    let feature = FeatureView {
        name: request.name,
        created_at: request.created_at,
        seeds: request.seeds,
        members: build_members(&member_ids, &reach),
        entrypoints: entrypoints.into_iter().collect(),
        resources: resources.into_iter().collect(),
        paths,
    };

    select_view_data(source, &member_ids, coverage, feature)
}

fn list_seed_nodes(source: &ViewData, request: &FeatureRequest) -> Vec<String> {
    let known: BTreeSet<&str> = source.nodes.iter().map(|node| node.id.as_str()).collect();
    let seed_nodes: BTreeSet<String> = request
        .seeds
        .iter()
        .flat_map(|seed| seed.nodes.iter())
        .filter(|node| known.contains(node.as_str()))
        .cloned()
        .collect();

    seed_nodes.into_iter().collect()
}

fn list_unresolved_seeds(source: &ViewData, request: &FeatureRequest) -> Vec<String> {
    let known: BTreeSet<&str> = source.nodes.iter().map(|node| node.id.as_str()).collect();

    request
        .seeds
        .iter()
        .filter(|seed| !seed.nodes.iter().any(|node| known.contains(node.as_str())))
        .map(|seed| seed.target.clone())
        .collect()
}

fn walk_feature(seed_nodes: &[String], graph: &FeatureGraph) -> FeatureReach {
    let (up, up_cut_at) = walk_direction(seed_nodes, FeatureDirection::Up, graph);
    let (down, down_cut_at) = walk_direction(seed_nodes, FeatureDirection::Down, graph);

    FeatureReach {
        up,
        down,
        cut_at: up_cut_at.into_iter().chain(down_cut_at).collect(),
    }
}

fn walk_direction(
    seed_nodes: &[String],
    direction: FeatureDirection,
    graph: &FeatureGraph,
) -> (Vec<SeedReach>, BTreeSet<String>) {
    let mut budget = WalkBudget::new(FEATURE_NODE_LIMIT, seed_nodes);
    let reaches = seed_nodes
        .iter()
        .map(|seed| SeedReach::walk(seed, direction, graph, &mut budget))
        .collect();

    (reaches, budget.cut_at)
}

fn collect_member_ids(reach: &FeatureReach) -> BTreeSet<String> {
    reach
        .up
        .iter()
        .chain(&reach.down)
        .flat_map(|seed_reach| seed_reach.distances.keys().cloned())
        .collect()
}

fn collect_ends(reaches: &[SeedReach], is_end: impl Fn(&str) -> bool) -> BTreeSet<String> {
    reaches
        .iter()
        .flat_map(|seed_reach| seed_reach.distances.keys())
        .filter(|id| is_end(id))
        .cloned()
        .collect()
}

fn list_resource_ids(source: &ViewData) -> BTreeSet<&str> {
    source
        .nodes
        .iter()
        .filter(|node| matches!(node.layer, NodeLayer::Table | NodeLayer::External))
        .map(|node| node.id.as_str())
        .collect()
}

fn list_unreached_seeds(up: &[SeedReach], entrypoints: &BTreeSet<String>) -> Vec<String> {
    up.iter()
        .filter(|seed_reach| {
            !seed_reach
                .distances
                .keys()
                .any(|id| entrypoints.contains(id))
        })
        .map(|seed_reach| seed_reach.seed.clone())
        .collect()
}

fn build_members(member_ids: &BTreeSet<String>, reach: &FeatureReach) -> Vec<FeatureMember> {
    member_ids
        .iter()
        .map(|id| FeatureMember {
            node: id.clone(),
            up: find_nearest(&reach.up, id),
            down: find_nearest(&reach.down, id),
            seeds: list_reaching_seeds(reach, id),
        })
        .collect()
}

fn find_nearest(reaches: &[SeedReach], id: &str) -> Option<usize> {
    reaches
        .iter()
        .filter_map(|seed_reach| seed_reach.distances.get(id).copied())
        .min()
}

fn list_reaching_seeds(reach: &FeatureReach, id: &str) -> Vec<String> {
    let seeds: BTreeSet<String> = reach
        .up
        .iter()
        .chain(&reach.down)
        .filter(|seed_reach| seed_reach.distances.contains_key(id))
        .map(|seed_reach| seed_reach.seed.clone())
        .collect();

    seeds.into_iter().collect()
}

fn collect_paths(
    reach: &FeatureReach,
    (entrypoints, resources): (&BTreeSet<String>, &BTreeSet<String>),
) -> (Vec<FeaturePath>, usize) {
    let up_paths = reach
        .up
        .iter()
        .flat_map(|seed_reach| build_paths(seed_reach, FeatureDirection::Up, entrypoints));
    let down_paths = reach
        .down
        .iter()
        .flat_map(|seed_reach| build_paths(seed_reach, FeatureDirection::Down, resources));
    let mut paths: Vec<FeaturePath> = up_paths.chain(down_paths).collect();
    let omitted_paths = paths.len().saturating_sub(FEATURE_PATH_LIMIT);

    paths.truncate(FEATURE_PATH_LIMIT);

    (paths, omitted_paths)
}

fn build_paths(
    seed_reach: &SeedReach,
    direction: FeatureDirection,
    ends: &BTreeSet<String>,
) -> Vec<FeaturePath> {
    seed_reach
        .distances
        .keys()
        .filter(|id| ends.contains(*id) && **id != seed_reach.seed)
        .map(|end| build_path(seed_reach, direction, end))
        .collect()
}

fn build_path(seed_reach: &SeedReach, direction: FeatureDirection, end: &str) -> FeaturePath {
    let (mut nodes, mut edges) = seed_reach.trace_chain(end);

    if direction == FeatureDirection::Down {
        nodes.reverse();
        edges.reverse();
    }

    FeaturePath {
        direction,
        seed: seed_reach.seed.clone(),
        end: end.to_owned(),
        nodes,
        edges,
    }
}

fn select_view_data(
    source: &ViewData,
    member_ids: &BTreeSet<String>,
    coverage: Coverage,
    feature: FeatureView,
) -> ViewData {
    let nodes: Vec<ViewNode> = source
        .nodes
        .iter()
        .filter(|node| member_ids.contains(&node.id))
        .cloned()
        .collect();
    let card_keys: BTreeSet<&str> = nodes.iter().map(|node| node.card.as_str()).collect();

    ViewData {
        version: source.version,
        kind: ViewKind::Feature,
        base: source.base.clone(),
        head: source.head.clone(),
        coverage,
        edges: source
            .edges
            .iter()
            .filter(|edge| {
                !edge.from_base && member_ids.contains(&edge.from) && member_ids.contains(&edge.to)
            })
            .cloned()
            .collect(),
        cards: source
            .cards
            .iter()
            .filter(|card| card_keys.contains(card.key.as_str()))
            .cloned()
            .collect(),
        nodes,
        changes: Vec::new(),
        tables: Vec::new(),
        review: ReviewView::default(),
        architecture: None,
        feature: Some(feature),
        docs: select_entries(&source.docs, |id| member_ids.contains(id)),
        schema: select_schema(source, member_ids),
        database_kinds: source.database_kinds.clone(),
        table_databases: select_entries(&source.table_databases, |table| {
            member_ids.contains(&format!("{TABLE_ID_PREFIX}{table}"))
        }),
        column_access: select_column_access(source, member_ids),
        external_calls: select_external_calls(source, member_ids),
        diffs: select_entries(&source.diffs, |id| member_ids.contains(id)),
        source_url: source.source_url.clone(),
    }
}

fn select_schema(source: &ViewData, member_ids: &BTreeSet<String>) -> Vec<SchemaTable> {
    source
        .schema
        .iter()
        .filter(|table| member_ids.contains(&format!("{TABLE_ID_PREFIX}{}", table.name)))
        .cloned()
        .collect()
}

fn select_column_access(source: &ViewData, member_ids: &BTreeSet<String>) -> Vec<ColumnAccess> {
    source
        .column_access
        .iter()
        .filter(|access| {
            member_ids.contains(&access.from)
                && member_ids.contains(&format!("{TABLE_ID_PREFIX}{}", access.table))
        })
        .cloned()
        .collect()
}

fn select_external_calls(source: &ViewData, member_ids: &BTreeSet<String>) -> Vec<ExternalCall> {
    source
        .external_calls
        .iter()
        .filter(|call| {
            member_ids.contains(&call.from)
                && member_ids.contains(&format!("{EXTERNAL_ID_PREFIX}{}", call.service))
        })
        .cloned()
        .collect()
}

fn select_entries<Entry: Clone>(
    entries_by_id: &BTreeMap<String, Entry>,
    is_kept: impl Fn(&str) -> bool,
) -> BTreeMap<String, Entry> {
    entries_by_id
        .iter()
        .filter(|(id, _)| is_kept(id))
        .map(|(id, entry)| (id.clone(), entry.clone()))
        .collect()
}
