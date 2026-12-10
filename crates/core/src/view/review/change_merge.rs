use std::collections::BTreeSet;

use crate::compare::ChangeKind;
use crate::schema::SourceLocation;
use crate::trace::{ChangeTrace, EntrypointPath};
use crate::view::ViewGraph;
use crate::view::review::{ReviewChange, ReviewChangeKind, merge_tables};

const SIGNATURE_GROUP_SIZE: usize = 2;
const NAME_SEPARATOR: &str = "→";

/// 畫面上的改動清單：同一個檔案裡同名的方法一刪一增合成一筆簽章改動，其他一個改動一筆。
#[must_use]
pub fn merge_review_changes(changes: &[ChangeTrace], graph: &ViewGraph) -> Vec<ReviewChange> {
    let mut groups: Vec<(String, Vec<&ChangeTrace>)> = Vec::new();

    for change in changes {
        let group_key = format!("{}|{}", find_path(&change.id, graph), change.name);

        match groups
            .iter_mut()
            .find(|(known_key, _)| *known_key == group_key)
        {
            Some((_, group)) => group.push(change),
            None => groups.push((group_key, vec![change])),
        }
    }

    groups
        .into_iter()
        .flat_map(|(_, group)| expand_group(&group, graph))
        .collect()
}

fn find_path<'graph>(id: &str, graph: &'graph ViewGraph) -> &'graph str {
    find_location(id, graph).map_or("", |location| location.path.as_str())
}

fn find_location<'graph>(id: &str, graph: &'graph ViewGraph) -> Option<&'graph SourceLocation> {
    graph.find_node(id)?.location.as_ref()
}

fn expand_group(group: &[&ChangeTrace], graph: &ViewGraph) -> Vec<ReviewChange> {
    if is_signature_change(group) {
        return vec![merge_signature_group(group, graph)];
    }

    group
        .iter()
        .map(|change| convert_change(change, graph))
        .collect()
}

fn is_signature_change(group: &[&ChangeTrace]) -> bool {
    let kinds: BTreeSet<ChangeKind> = group.iter().map(|change| change.change).collect();

    group.len() == SIGNATURE_GROUP_SIZE
        && kinds.contains(&ChangeKind::Added)
        && kinds.contains(&ChangeKind::Removed)
}

fn convert_change(change: &ChangeTrace, graph: &ViewGraph) -> ReviewChange {
    ReviewChange {
        key: change.id.clone(),
        symbol_ids: vec![change.id.clone()],
        name: change.name.clone(),
        kind: change.change.into(),
        location: find_location(&change.id, graph).cloned(),
        entrypoints: change.entrypoints.clone(),
        tables: change.tables.clone(),
    }
}

fn merge_signature_group(group: &[&ChangeTrace], graph: &ViewGraph) -> ReviewChange {
    let mut ordered: Vec<&ChangeTrace> = group.to_vec();

    ordered.sort_by_key(|change| change.change != ChangeKind::Added);

    let added_id = ordered.first().map_or("", |change| change.id.as_str());
    let added_name = ordered.first().map_or("", |change| change.name.as_str());
    let tables: Vec<_> = ordered
        .iter()
        .flat_map(|change| change.tables.iter().cloned())
        .collect();

    ReviewChange {
        key: added_id.to_owned(),
        symbol_ids: ordered.iter().map(|change| change.id.clone()).collect(),
        name: added_name.to_owned(),
        kind: ReviewChangeKind::Signature,
        location: find_location(added_id, graph).cloned(),
        entrypoints: merge_entrypoints(&ordered),
        tables: merge_tables(&tables),
    }
}

fn merge_entrypoints(changes: &[&ChangeTrace]) -> Vec<EntrypointPath> {
    let mut seen_keys: BTreeSet<String> = BTreeSet::new();

    changes
        .iter()
        .flat_map(|change| &change.entrypoints)
        .filter(|entrypoint| {
            let names = entrypoint.names.join(NAME_SEPARATOR);
            let route_key = format!("{:?}|{}|{names}", entrypoint.kind, entrypoint.route);

            seen_keys.insert(route_key)
        })
        .cloned()
        .collect()
}
