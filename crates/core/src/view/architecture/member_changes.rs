use std::collections::{BTreeMap, BTreeSet};

use crate::schema::{Snapshot, Symbol};
use crate::view::architecture::{MemberPlacement, ProjectLookup, SystemMap, TypeIndex};
use crate::view::review::{ReviewChange, ReviewChangeKind};

/// 系統地圖上每張卡這次改到的成員：key 是類別 key，值是卡上的成員名稱對改動種類。
#[must_use]
pub fn map_member_changes(
    map: &SystemMap,
    head: &Snapshot,
    review_changes: &[ReviewChange],
) -> BTreeMap<String, BTreeMap<String, ReviewChangeKind>> {
    let projects: Vec<ProjectLookup> = head.projects.iter().map(ProjectLookup::new).collect();
    let types = TypeIndex::new(&head.type_declarations);
    let symbols_by_id: BTreeMap<&str, &Symbol> = head
        .symbols
        .iter()
        .map(|symbol| (symbol.id.as_str(), symbol))
        .collect();
    let class_members = list_class_members(map);
    let locate_member = |id: &String| {
        let symbol = symbols_by_id.get(id.as_str()).copied();

        MemberPlacement::locate(id, symbol, (&projects, &types))
    };
    let mut member_changes: BTreeMap<String, BTreeMap<String, ReviewChangeKind>> = BTreeMap::new();

    for change in review_changes {
        let shown_placements =
            change
                .symbol_ids
                .iter()
                .filter_map(locate_member)
                .filter(|placement| {
                    class_members
                        .contains(&(placement.class_key.as_str(), placement.member.as_str()))
                });

        for placement in shown_placements {
            member_changes
                .entry(placement.class_key)
                .or_default()
                .insert(placement.member, change.kind);
        }
    }

    member_changes
}

fn list_class_members(map: &SystemMap) -> BTreeSet<(&str, &str)> {
    map.projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .flat_map(|class| {
            class
                .members
                .iter()
                .map(|member| (class.key.as_str(), member.as_str()))
        })
        .collect()
}
