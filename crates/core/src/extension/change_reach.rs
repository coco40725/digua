use std::collections::{BTreeMap, BTreeSet};

use crate::compare::{ChangeKind, compare_snapshots};
use crate::schema::{Edge, Snapshot, Symbol};

use super::diff_slicer::list_changed_lines;

/// 每個內容改過的 symbol，改到的行碰到哪些下游；邊沒記 `touch_lines`、或 diff 對不到行的 symbol 不列，表示不知道。
#[must_use]
pub fn compute_change_reach(
    base: &Snapshot,
    head: &Snapshot,
    repository_diff: &str,
) -> BTreeMap<String, Vec<String>> {
    let changed_lines_by_path = list_changed_lines(repository_diff);
    let symbols_by_id: BTreeMap<&str, &Symbol> = head
        .symbols
        .iter()
        .map(|symbol| (symbol.id.as_str(), symbol))
        .collect();
    let edges_by_source = group_edges_by_source(head);

    compare_snapshots(base, head)
        .into_iter()
        .filter(|change| change.change == ChangeKind::Body)
        .filter_map(|change| {
            let symbol = symbols_by_id.get(change.id.as_str())?;
            let changed_lines = list_symbol_lines(symbol, &changed_lines_by_path)?;
            let outgoing_edges = edges_by_source.get(change.id.as_str())?;

            Some((
                change.id,
                find_reached_targets(outgoing_edges, &changed_lines)?,
            ))
        })
        .collect()
}

fn group_edges_by_source(head: &Snapshot) -> BTreeMap<&str, Vec<&Edge>> {
    let mut edges_by_source: BTreeMap<&str, Vec<&Edge>> = BTreeMap::new();

    for edge in &head.edges {
        edges_by_source
            .entry(edge.from.as_str())
            .or_default()
            .push(edge);
    }

    edges_by_source
}

fn list_symbol_lines(
    symbol: &Symbol,
    changed_lines_by_path: &BTreeMap<String, BTreeSet<u32>>,
) -> Option<BTreeSet<u32>> {
    let location = &symbol.location;
    let changed_lines: BTreeSet<u32> = changed_lines_by_path
        .get(&location.path)?
        .range(location.start_line..=location.end_line)
        .copied()
        .collect();

    (!changed_lines.is_empty()).then_some(changed_lines)
}

fn find_reached_targets(edges: &[&Edge], changed_lines: &BTreeSet<u32>) -> Option<Vec<String>> {
    let touch_lines_by_edge: Vec<(&Edge, &[u32])> = edges
        .iter()
        .filter_map(|edge| Some((*edge, edge.evidence.as_ref()?.touch_lines.as_slice())))
        .filter(|(_, touch_lines)| !touch_lines.is_empty())
        .collect();

    if touch_lines_by_edge.is_empty() {
        return None;
    }

    let reached_targets: BTreeSet<String> = touch_lines_by_edge
        .into_iter()
        .filter(|(_, touch_lines)| touch_lines.iter().any(|line| changed_lines.contains(line)))
        .map(|(edge, _)| edge.to.clone())
        .collect();

    Some(reached_targets.into_iter().collect())
}
