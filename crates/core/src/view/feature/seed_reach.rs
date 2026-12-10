use std::collections::{BTreeMap, VecDeque};

use crate::view::feature::FeatureDirection;
use crate::view::feature::feature_graph::FeatureGraph;
use crate::view::feature::walk_budget::WalkBudget;
use crate::view::feature::walk_step::WalkStep;

/// 從一個起點往一個方向走到的節點：每個節點離起點幾跳，以及它是從哪個節點、經過哪條邊走到的。
pub(crate) struct SeedReach {
    pub seed: String,
    pub distances: BTreeMap<String, usize>,
    pub parents: BTreeMap<String, (String, String)>,
}

impl SeedReach {
    pub fn walk(
        seed: &str,
        direction: FeatureDirection,
        graph: &FeatureGraph,
        budget: &mut WalkBudget,
    ) -> Self {
        let mut reach = Self {
            seed: seed.to_owned(),
            distances: BTreeMap::from([(seed.to_owned(), 0)]),
            parents: BTreeMap::new(),
        };
        let mut queue = VecDeque::from([seed.to_owned()]);

        while let Some(current) = queue.pop_front() {
            let steps = graph.list_steps(&current, seed, direction);
            let entered: Vec<String> = steps
                .iter()
                .filter_map(|step| reach.walk_step(&current, step, budget))
                .collect();

            queue.extend(entered);
        }

        reach
    }

    fn walk_step(
        &mut self,
        current: &str,
        step: &WalkStep,
        budget: &mut WalkBudget,
    ) -> Option<String> {
        let is_visited = self.distances.contains_key(&step.next);

        if is_visited || !budget.remember(&step.next, current) {
            return None;
        }

        let distance = self.distances.get(current).copied().unwrap_or_default() + 1;

        self.distances.insert(step.next.clone(), distance);
        self.parents
            .insert(step.next.clone(), (current.to_owned(), step.edge.clone()));

        Some(step.next.clone())
    }

    pub fn trace_chain(&self, end: &str) -> (Vec<String>, Vec<String>) {
        let mut nodes = vec![end.to_owned()];
        let mut edges: Vec<String> = Vec::new();
        let mut current = end.to_owned();

        while let Some((previous, edge)) = self.parents.get(&current) {
            nodes.push(previous.clone());
            edges.push(edge.clone());
            current.clone_from(previous);
        }

        (nodes, edges)
    }
}
