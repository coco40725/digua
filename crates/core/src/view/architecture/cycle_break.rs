use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::{
    BreakEdge, DependencyEdge, FeedbackArcSet, ReferenceSite, WeightedArc,
};

/// 拿掉就能解開一個循環的線，引用數少的排前面，合計 `references`；`exact` 為真時保證是引用數最少的一組，
/// 否則是貪婪排法找到的一組，不超過循環裡全部引用的一半。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CycleBreak {
    pub references: usize,
    pub exact: bool,
    pub edges: Vec<BreakEdge>,
}

impl CycleBreak {
    pub fn new(
        members: &[String],
        edges: &[DependencyEdge],
        locate_sites: impl Fn(&DependencyEdge) -> Vec<ReferenceSite>,
    ) -> Self {
        let positions: BTreeMap<&str, usize> = members
            .iter()
            .enumerate()
            .map(|(position, unit_id)| (unit_id.as_str(), position))
            .collect();
        let (cycle_edges, arcs): (Vec<&DependencyEdge>, Vec<WeightedArc>) = edges
            .iter()
            .filter_map(|edge| Some((edge, locate_arc(edge, &positions)?)))
            .unzip();
        let arc_set = FeedbackArcSet::new(members.len(), &arcs);
        let mut break_edges: Vec<BreakEdge> = arc_set
            .arcs
            .iter()
            .filter_map(|arc_id| cycle_edges.get(*arc_id))
            .map(|edge| BreakEdge {
                from: edge.from.clone(),
                to: edge.to.clone(),
                count: edge.count,
                sites: locate_sites(edge),
            })
            .collect();

        break_edges.sort_by_key(|edge| (edge.count, edge.from.clone(), edge.to.clone()));

        Self {
            references: break_edges.iter().map(|edge| edge.count).sum(),
            exact: arc_set.exact,
            edges: break_edges,
        }
    }
}

fn locate_arc(edge: &DependencyEdge, positions: &BTreeMap<&str, usize>) -> Option<WeightedArc> {
    Some(WeightedArc {
        from: *positions.get(edge.from.as_str())?,
        to: *positions.get(edge.to.as_str())?,
        weight: edge.count,
    })
}
