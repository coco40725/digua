use std::collections::BTreeSet;

/// 一個方向最多收幾個起點以外的節點；收滿之後還想往外走的節點記在 `cut_at`。
pub(crate) struct WalkBudget {
    limit: usize,
    seeds: BTreeSet<String>,
    collected: BTreeSet<String>,
    pub cut_at: BTreeSet<String>,
}

impl WalkBudget {
    pub fn new(limit: usize, seeds: &[String]) -> Self {
        Self {
            limit,
            seeds: seeds.iter().cloned().collect(),
            collected: BTreeSet::new(),
            cut_at: BTreeSet::new(),
        }
    }

    pub fn remember(&mut self, node: &str, from: &str) -> bool {
        if self.seeds.contains(node) || self.collected.contains(node) {
            return true;
        }

        if self.collected.len() >= self.limit {
            self.cut_at.insert(from.to_owned());

            return false;
        }

        self.collected.insert(node.to_owned());

        true
    }
}
