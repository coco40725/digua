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
    ) -> Self {
        let mut reach = Self {
            seed: seed.to_owned(),
            reached: BTreeSet::from([seed.to_owned()]),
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
        let is_visited = self.reached.contains(&step.next);

        if is_visited || !budget.remember(&step.next, current) {
            return None;
        }

        self.reached.insert(step.next.clone());

        Some(step.next.clone())
    }
}
