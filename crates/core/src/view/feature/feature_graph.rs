use std::collections::{BTreeMap, BTreeSet};

use crate::compare::ChangeKind;
use crate::view::feature::FeatureDirection;
use crate::view::feature::walk_step::WalkStep;
use crate::view::{ViewData, ViewEdge, ViewEdgeKind};

/// 功能子圖走的圖：`ViewData` 裡 head 這邊的邊，依方向排好每個節點下一步能走的邊，另外記哪些節點是入口。
pub(crate) struct FeatureGraph {
    down_steps_by_node: BTreeMap<String, Vec<WalkStep>>,
    up_steps_by_node: BTreeMap<String, Vec<WalkStep>>,
    entrypoints: BTreeSet<String>,
}

impl FeatureGraph {
    pub fn new(view: &ViewData) -> Self {
        let removed: BTreeSet<&str> = view
            .nodes
            .iter()
            .filter(|node| node.change == Some(ChangeKind::Removed))
            .map(|node| node.id.as_str())
            .collect();
        let head_edges: Vec<&ViewEdge> = view
            .edges
            .iter()
            .filter(|edge| !edge.from_base)
            .filter(|edge| {
                !removed.contains(edge.from.as_str()) && !removed.contains(edge.to.as_str())
            })
            .collect();

        Self {
            down_steps_by_node: group_steps(&head_edges, FeatureDirection::Down),
            up_steps_by_node: group_steps(&head_edges, FeatureDirection::Up),
            entrypoints: view
                .nodes
                .iter()
                .filter(|node| node.entrypoint.is_some() && !removed.contains(node.id.as_str()))
                .map(|node| node.id.clone())
                .collect(),
        }
    }

    pub fn is_entrypoint(&self, id: &str) -> bool {
        self.entrypoints.contains(id)
    }

    pub fn list_steps(
        &self,
        current: &str,
        origin: &str,
        direction: FeatureDirection,
    ) -> Vec<&WalkStep> {
        let steps_by_node = match direction {
            FeatureDirection::Down => &self.down_steps_by_node,
            FeatureDirection::Up => &self.up_steps_by_node,
        };
        let is_passed_entrypoint =
            direction == FeatureDirection::Up && current != origin && self.is_entrypoint(current);

        steps_by_node
            .get(current)
            .map_or(&[][..], Vec::as_slice)
            .iter()
            .filter(|step| !is_passed_entrypoint || step.kind == ViewEdgeKind::Requests)
            .collect()
    }
}

fn group_steps(
    edges: &[&ViewEdge],
    direction: FeatureDirection,
) -> BTreeMap<String, Vec<WalkStep>> {
    let mut steps_by_node: BTreeMap<String, Vec<WalkStep>> = BTreeMap::new();

    for edge in edges {
        let (from, next) = match direction {
            FeatureDirection::Down => (&edge.from, &edge.to),
            FeatureDirection::Up => (&edge.to, &edge.from),
        };

        steps_by_node
            .entry(from.clone())
            .or_default()
            .push(WalkStep {
                next: next.clone(),
                edge: edge.id.clone(),
                kind: edge.kind,
            });
    }

    steps_by_node
}
