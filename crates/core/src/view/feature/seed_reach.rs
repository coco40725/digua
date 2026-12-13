use std::collections::{BTreeSet, VecDeque};

use crate::view::feature::FeatureDirection;
use crate::view::feature::feature_graph::FeatureGraph;
use crate::view::feature::walk_budget::WalkBudget;
use crate::view::feature::walk_step::WalkStep;

/// 從一個起點往一個方向走到的節點，含起點自己。
pub(crate) struct SeedReach {
    pub seed: String,
    pub reached: BTreeSet<String>,
}

impl SeedReach {
    pub fn walk(
        seed: &str,
        direction: FeatureDirection,
        graph: &FeatureGraph,
        budget: &mut WalkBudget,
        max_depth: Option<usize>,
    ) -> Self {
        let mut reach = Self {
            seed: seed.to_owned(),
            reached: BTreeSet::from([seed.to_owned()]),
        };
        let mut queue = VecDeque::from([(seed.to_owned(), 0usize)]);

        while let Some((current, depth)) = queue.pop_front() {
            let entered =
                reach.expand_layer(&current, (depth, max_depth), direction, graph, budget);

            queue.extend(entered);
        }

        reach
    }

    fn expand_layer(
        &mut self,
        current: &str,
        (depth, max_depth): (usize, Option<usize>),
        direction: FeatureDirection,
        graph: &FeatureGraph,
        budget: &mut WalkBudget,
    ) -> Vec<(String, usize)> {
        if max_depth.is_some_and(|limit| depth >= limit) {
            return Vec::new();
        }

        let steps = graph.list_steps(current, &self.seed, direction);

        steps
            .iter()
            .filter_map(|step| self.walk_step(current, step, budget))
            .map(|next| (next, depth + 1))
            .collect()
    }

    fn walk_step(
        &mut self,
        current: &str,
        step: &WalkStep,
        budget: &mut WalkBudget,
    ) -> Option<String> {
        let is_visited = self.reached.contains(&step.next);

        if is_visited || !budget.remember(&step.next, current) {
            return None;
        }

        self.reached.insert(step.next.clone());

        Some(step.next.clone())
    }
}
