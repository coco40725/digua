use std::collections::{BTreeMap, BTreeSet};

use crate::schema::{BoundaryCheck, BoundaryConfig};
use crate::view::architecture::{BoundaryConfigSummary, BoundaryRuleSummary, BoundaryVerdict};

const FILE_CLASS_PREFIX: &str = "ts:";

#[derive(Default)]
struct PairVerdict {
    covering: BTreeSet<usize>,
    violating: BTreeSet<usize>,
}

/// 快照裡的邊界規則整理成「哪一對類別被哪幾條規則檢查、違反了哪幾條」。
#[derive(Default)]
pub struct BoundaryIndex {
    pub rules: Vec<BoundaryRuleSummary>,
    pub configs: Vec<BoundaryConfigSummary>,
    verdicts_by_pair: BTreeMap<(String, String), PairVerdict>,
}

impl BoundaryIndex {
    #[must_use]
    pub fn new(boundary_configs: &[BoundaryConfig]) -> Self {
        let mut index = Self::default();

        for config in boundary_configs {
            index.add_config(config);
        }

        index
    }

    pub fn compute_verdict<'pair>(
        &self,
        class_pairs: impl IntoIterator<Item = (&'pair str, &'pair str)>,
    ) -> BoundaryVerdict {
        let mut verdict = BoundaryVerdict::default();
        let mut covering_sets: Vec<&BTreeSet<usize>> = Vec::new();

        for (from_key, to_key) in class_pairs {
            let pair_key = (from_key.to_owned(), to_key.to_owned());
            let pair_verdict = self.verdicts_by_pair.get(&pair_key);

            covering_sets.push(pair_verdict.map_or(&EMPTY_RULES, |found| &found.covering));
            verdict
                .violated_rules
                .extend(pair_verdict.into_iter().flat_map(|found| &found.violating));
        }

        verdict.rules = merge_covering_rules(&covering_sets);

        verdict
    }

    fn add_config(&mut self, config: &BoundaryConfig) {
        self.configs.push(BoundaryConfigSummary {
            tool: config.tool.clone(),
            path: config.path.clone(),
            status: config.status,
            reason: config.reason.clone(),
            skipped_rules: config.skipped_rules.clone(),
        });

        for rule in &config.rules {
            let rule_index = self.rules.len();

            self.rules.push(BoundaryRuleSummary {
                tool: config.tool.clone(),
                config: config.path.clone(),
                name: rule.name.clone(),
                comment: rule.comment.clone(),
            });
            self.add_checks(rule_index, &rule.checks);
        }
    }

    fn add_checks(&mut self, rule_index: usize, checks: &[BoundaryCheck]) {
        for check in checks {
            self.add_check(rule_index, check);
        }
    }

    fn add_check(&mut self, rule_index: usize, check: &BoundaryCheck) {
        let pair_key = (
            format!("{FILE_CLASS_PREFIX}{}", check.from),
            format!("{FILE_CLASS_PREFIX}{}", check.to),
        );
        let pair_verdict = self.verdicts_by_pair.entry(pair_key).or_default();

        pair_verdict.covering.insert(rule_index);

        if check.violation {
            pair_verdict.violating.insert(rule_index);
        }
    }
}

static EMPTY_RULES: BTreeSet<usize> = BTreeSet::new();

fn merge_covering_rules(covering_sets: &[&BTreeSet<usize>]) -> BTreeSet<usize> {
    if covering_sets.is_empty() || covering_sets.iter().any(|covering| covering.is_empty()) {
        return BTreeSet::new();
    }

    covering_sets
        .iter()
        .flat_map(|covering| covering.iter().copied())
        .collect()
}
