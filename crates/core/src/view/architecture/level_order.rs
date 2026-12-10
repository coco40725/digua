use std::collections::{BTreeMap, BTreeSet};

use crate::view::architecture::{CycleBreak, DependencyEdge, RankedUnit, SystemRegion, UnitTree};

/// 一層裡單元在相依矩陣上的順序：先分區，再照 rank 由上往下，同一個循環排在一起；
/// 循環裡拿掉解開循環的線之後照用到的方向排，所以往回指的線就是那幾條。
pub struct LevelOrder {
    positions_by_unit: BTreeMap<String, usize>,
}

#[derive(PartialEq, Eq, PartialOrd, Ord)]
struct OrderKey {
    region: Option<SystemRegion>,
    rank: usize,
    group: String,
    position_in_group: usize,
    unit_id: String,
}

impl LevelOrder {
    #[must_use]
    pub fn new(
        ranked_units: &[RankedUnit],
        (edges, cycle_breaks): (&[DependencyEdge], &[CycleBreak]),
        tree: &UnitTree,
    ) -> Self {
        let cycle_places = place_cycle_members(ranked_units, edges, cycle_breaks);
        let mut keys: Vec<OrderKey> = ranked_units
            .iter()
            .map(|ranked| create_key(ranked, &cycle_places, tree))
            .collect();

        keys.sort();

        let positions_by_unit = keys
            .into_iter()
            .enumerate()
            .map(|(position, key)| (key.unit_id, position))
            .collect();

        Self { positions_by_unit }
    }

    #[must_use]
    pub fn find_position(&self, unit_id: &str) -> Option<usize> {
        self.positions_by_unit.get(unit_id).copied()
    }

    #[must_use]
    pub fn is_upward(&self, edge: &DependencyEdge) -> bool {
        let from = self.find_position(&edge.from);
        let to = self.find_position(&edge.to);

        matches!((from, to), (Some(from_position), Some(to_position)) if from_position > to_position)
    }

    #[must_use]
    pub fn mark_units(&self, ranked_units: Vec<RankedUnit>) -> Vec<RankedUnit> {
        ranked_units
            .into_iter()
            .map(|ranked| RankedUnit {
                order: self.find_position(&ranked.id).unwrap_or_default(),
                ..ranked
            })
            .collect()
    }

    pub fn mark_upward(&self, edges: &mut [DependencyEdge]) {
        for edge in edges {
            edge.upward = self.is_upward(edge);
        }
    }
}

fn create_key(
    ranked: &RankedUnit,
    cycle_places: &BTreeMap<String, (String, usize)>,
    tree: &UnitTree,
) -> OrderKey {
    let (group, position_in_group) = cycle_places
        .get(&ranked.id)
        .cloned()
        .unwrap_or_else(|| (ranked.id.clone(), 0));

    OrderKey {
        region: tree.find_unit(&ranked.id).map(|unit| unit.region),
        rank: ranked.rank,
        group,
        position_in_group,
        unit_id: ranked.id.clone(),
    }
}

fn place_cycle_members(
    ranked_units: &[RankedUnit],
    edges: &[DependencyEdge],
    cycle_breaks: &[CycleBreak],
) -> BTreeMap<String, (String, usize)> {
    let break_pairs: BTreeSet<(&str, &str)> = cycle_breaks
        .iter()
        .flat_map(|cycle_break| &cycle_break.edges)
        .map(|edge| (edge.from.as_str(), edge.to.as_str()))
        .collect();
    let kept_edges: Vec<&DependencyEdge> = edges
        .iter()
        .filter(|edge| !break_pairs.contains(&(edge.from.as_str(), edge.to.as_str())))
        .collect();
    let mut members_by_cycle: BTreeMap<usize, BTreeSet<String>> = BTreeMap::new();

    for ranked in ranked_units {
        if let Some(cycle) = ranked.cycle {
            members_by_cycle
                .entry(cycle)
                .or_default()
                .insert(ranked.id.clone());
        }
    }

    members_by_cycle
        .into_values()
        .flat_map(|member_ids| {
            let group = member_ids.first().cloned().unwrap_or_default();

            sort_cycle_members(member_ids, &kept_edges)
                .into_iter()
                .enumerate()
                .map(move |(position, unit_id)| (unit_id, (group.clone(), position)))
        })
        .collect()
}

fn sort_cycle_members(member_ids: BTreeSet<String>, kept_edges: &[&DependencyEdge]) -> Vec<String> {
    let mut remaining = member_ids;
    let mut sorted_ids: Vec<String> = Vec::new();

    while let Some(unit_id) = find_unused_member(&remaining, kept_edges) {
        remaining.remove(&unit_id);
        sorted_ids.push(unit_id);
    }

    sorted_ids.extend(remaining);

    sorted_ids
}

fn find_unused_member(
    remaining: &BTreeSet<String>,
    kept_edges: &[&DependencyEdge],
) -> Option<String> {
    remaining
        .iter()
        .find(|unit_id| {
            !kept_edges.iter().any(|edge| {
                edge.to == **unit_id && edge.from != **unit_id && remaining.contains(&edge.from)
            })
        })
        .cloned()
}
