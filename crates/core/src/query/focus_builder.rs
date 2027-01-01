use std::collections::{BTreeMap, BTreeSet};

use crate::graph::CodeGraph;
use crate::query::{
    FOCUS_VERSION, Focus, FocusLookup, FocusPick, FocusRequest, FocusRole, FocusTarget,
    ResolvedTarget, TargetLookup, UnresolvedReason, UnresolvedTarget, build_view_graph_index,
    find_focus_target, list_target_nodes,
};
use crate::view::ViewData;
use crate::view::feature::{FEATURE_NODE_LIMIT, walk_feature_subgraph};

/// 把一個焦點目標字串照 `find_focus_target` 的規則對到 `ViewData` 的節點；目標存在卻沒有節點時算沒對到。
#[must_use]
pub fn resolve_focus_target(view: &ViewData, graph: &CodeGraph, target: &str) -> FocusLookup {
    let focus_target = match find_focus_target(graph, target) {
        TargetLookup::Found(focus_target) => focus_target,
        TargetLookup::Ambiguous(candidates) => return FocusLookup::Ambiguous(candidates),
        TargetLookup::Missing => return FocusLookup::Missing,
    };
    let nodes = list_target_nodes(view, &focus_target);

    if nodes.is_empty() {
        return FocusLookup::Missing;
    }

    let card = match focus_target {
        FocusTarget::Card(card) => Some(card),
        FocusTarget::Symbol(_) | FocusTarget::Table(_) | FocusTarget::Route(_) => None,
    };

    FocusLookup::Found(ResolvedTarget { card, nodes })
}

/// 照 agent 給的目標字串算出焦點：起點往上往下走到的節點都是要展開的成員，直接列出的卡、
/// 要展開的成員、要選取的東西各自對到 `ViewData`；沒給選取時選起點。沒對到的記在 `unresolved`。
#[must_use]
pub fn build_focus(view: &ViewData, name: &str, request: FocusRequest, created_at: &str) -> Focus {
    let graph = build_view_graph_index(view);
    let cards_by_node = map_node_cards(view);
    let mut unresolved: Vec<UnresolvedTarget> = Vec::new();
    let seeds = resolve_targets(
        view,
        &graph,
        (&request.seeds, FocusRole::Seed),
        &mut unresolved,
    );
    let shown = resolve_targets(
        view,
        &graph,
        (&request.show, FocusRole::Show),
        &mut unresolved,
    );
    let expanded = resolve_targets(
        view,
        &graph,
        (&request.expand, FocusRole::Expand),
        &mut unresolved,
    );
    let picked = resolve_targets(
        view,
        &graph,
        (&request.select, FocusRole::Select),
        &mut unresolved,
    );
    let subgraph = walk_feature_subgraph(view, &list_nodes(&seeds), request.depth);
    let members: BTreeSet<String> = subgraph
        .nodes
        .into_iter()
        .chain(list_nodes(&expanded))
        .collect();
    let picked_targets = if request.select.is_empty() {
        &seeds
    } else {
        &picked
    };
    let selected = list_picks(picked_targets, &cards_by_node);
    let cards = collect_cards(&cards_by_node, (&members, &shown, &selected));

    Focus {
        version: FOCUS_VERSION,
        name: name.to_owned(),
        created_at: created_at.to_owned(),
        head: view.head.clone(),
        request,
        cards,
        members: members.into_iter().collect(),
        selected,
        unresolved,
        unreached: subgraph.unreached,
        truncated: !subgraph.cut_at.is_empty(),
        node_limit: FEATURE_NODE_LIMIT,
        cut_at: subgraph.cut_at,
    }
}

fn map_node_cards(view: &ViewData) -> BTreeMap<String, String> {
    view.nodes
        .iter()
        .map(|node| (node.id.clone(), node.card.clone()))
        .collect()
}

fn resolve_targets(
    view: &ViewData,
    graph: &CodeGraph,
    (targets, role): (&[String], FocusRole),
    unresolved: &mut Vec<UnresolvedTarget>,
) -> Vec<ResolvedTarget> {
    let mut resolved_targets: Vec<ResolvedTarget> = Vec::new();

    for target in targets {
        let reason = match resolve_focus_target(view, graph, target) {
            FocusLookup::Found(resolved) => {
                resolved_targets.push(resolved);

                continue;
            }
            FocusLookup::Ambiguous(_) => UnresolvedReason::Ambiguous,
            FocusLookup::Missing => UnresolvedReason::Missing,
        };

        unresolved.push(UnresolvedTarget {
            target: target.clone(),
            role,
            reason,
        });
    }

    resolved_targets
}

fn list_nodes(targets: &[ResolvedTarget]) -> Vec<String> {
    targets
        .iter()
        .flat_map(|target| target.nodes.iter().cloned())
        .collect()
}

fn list_picks(
    targets: &[ResolvedTarget],
    cards_by_node: &BTreeMap<String, String>,
) -> Vec<FocusPick> {
    let mut picks: Vec<FocusPick> = Vec::new();
    let candidates = targets
        .iter()
        .flat_map(|target| list_target_picks(target, cards_by_node));

    for pick in candidates {
        if !picks.contains(&pick) {
            picks.push(pick);
        }
    }

    picks
}

fn list_target_picks(
    target: &ResolvedTarget,
    cards_by_node: &BTreeMap<String, String>,
) -> Vec<FocusPick> {
    if let Some(card) = &target.card {
        return vec![FocusPick {
            card: card.clone(),
            member: None,
        }];
    }

    target
        .nodes
        .iter()
        .filter_map(|node| {
            let card = cards_by_node.get(node)?;

            Some(FocusPick {
                card: card.clone(),
                member: Some(node.clone()),
            })
        })
        .collect()
}

fn collect_cards(
    cards_by_node: &BTreeMap<String, String>,
    (members, shown, selected): (&BTreeSet<String>, &[ResolvedTarget], &[FocusPick]),
) -> Vec<String> {
    let shown_nodes = shown.iter().flat_map(|target| &target.nodes);
    let node_cards = members
        .iter()
        .chain(shown_nodes)
        .filter_map(|node| cards_by_node.get(node).cloned());
    let picked_cards = selected.iter().map(|pick| pick.card.clone());
    let cards: BTreeSet<String> = node_cards.chain(picked_cards).collect();

    cards.into_iter().collect()
}
