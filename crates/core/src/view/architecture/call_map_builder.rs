use std::collections::{BTreeMap, BTreeSet};

use crate::graph::{CodeGraph, DispatchedCalls};
use crate::schema::{DbAccess, Snapshot};
use crate::trace::sql::parse_aliased_accesses;
use crate::view::architecture::system_map_builder::build_running_map;
use crate::view::architecture::{CallMap, HeldStatements, MemberPlacement, SystemGraph};
use crate::view::{ViewEdge, ViewEdgeKind};

/// 路徑清單走的地圖：extractor 知道實際跑到誰的呼叫只留實際執行的那條，同一個類別裡的也留。
#[must_use]
pub fn build_call_map(head: &Snapshot, code: &CodeGraph, view_edges: &[ViewEdge]) -> CallMap {
    let graph = SystemGraph::new(head, &code.linked_requests);
    let dispatched_calls = DispatchedCalls::new(&head.dispatches);
    let running_edges = view_edges.iter().filter(|edge| {
        edge.kind != ViewEdgeKind::Calls || !dispatched_calls.has_replacement(&edge.from, &edge.to)
    });

    CallMap::new(
        build_running_map(&head.dispatches, running_edges, &graph),
        map_changed_tables(head, code, &graph),
        collect_saving_members(head, &graph),
        collect_held_statements(head, code, &graph),
    )
}

fn map_changed_tables(
    head: &Snapshot,
    code: &CodeGraph,
    graph: &SystemGraph,
) -> BTreeMap<String, BTreeSet<String>> {
    let mut changed_tables_by_member: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();

    for change in &head.entity_changes {
        if let Some(placement) = graph.placements.get(&change.from) {
            changed_tables_by_member
                .entry(format_member_key(placement))
                .or_default()
                .insert(code.table_aliases.resolve(&change.table));
        }
    }

    changed_tables_by_member
}

fn collect_saving_members(head: &Snapshot, graph: &SystemGraph) -> BTreeSet<String> {
    head.entity_saves
        .iter()
        .filter_map(|id| graph.placements.get(id))
        .map(format_member_key)
        .collect()
}

fn collect_held_statements(
    head: &Snapshot,
    code: &CodeGraph,
    graph: &SystemGraph,
) -> HeldStatements {
    let class_keys_by_type_id: BTreeMap<&str, &str> = graph
        .declarations_by_class_key
        .iter()
        .map(|(class_key, declaration)| (declaration.id.as_str(), class_key.as_str()))
        .collect();
    let mut held_statements = HeldStatements::default();

    for ((from, table), accesses) in group_table_accesses(head, code) {
        let holders = find_common_holders(&accesses, &class_keys_by_type_id);

        if let (Some(holders), Some(placement)) = (holders, graph.placements.get(from)) {
            let member_use = (format_member_key(placement), format!("table:{table}"));

            held_statements.insert(&placement.class_key, member_use, holders);
        }
    }

    held_statements
}

fn group_table_accesses<'snapshot>(
    head: &'snapshot Snapshot,
    code: &CodeGraph,
) -> BTreeMap<(&'snapshot str, String), Vec<&'snapshot DbAccess>> {
    let mut accesses_by_use: BTreeMap<(&str, String), Vec<&DbAccess>> = BTreeMap::new();
    let sharing_members: BTreeSet<&str> = head
        .db_access
        .iter()
        .filter(|access| !access.held_by.is_empty())
        .map(|access| access.from.as_str())
        .collect();

    for access in &head.db_access {
        if !sharing_members.contains(access.from.as_str()) {
            continue;
        }

        for table_access in parse_aliased_accesses(&access.sql, &code.table_aliases) {
            accesses_by_use
                .entry((access.from.as_str(), table_access.table))
                .or_default()
                .push(access);
        }
    }

    accesses_by_use
}

fn find_common_holders(
    accesses: &[&DbAccess],
    class_keys_by_type_id: &BTreeMap<&str, &str>,
) -> Option<BTreeSet<String>> {
    if accesses.iter().any(|access| access.held_by.is_empty()) {
        return None;
    }

    accesses
        .iter()
        .flat_map(|access| &access.held_by)
        .map(|type_id| {
            class_keys_by_type_id
                .get(type_id.as_str())
                .map(|key| (*key).to_owned())
        })
        .collect()
}

fn format_member_key(placement: &MemberPlacement) -> String {
    format!("class:{}#{}", placement.class_key, placement.member)
}
