use std::collections::{BTreeMap, BTreeSet};

use crate::schema::{BoundaryCheck, BoundaryConfig, BoundaryConfigStatus, ProjectEntry};
use crate::view::architecture::{BoundaryConfigSummary, BoundaryRuleSummary, BoundaryVerdict};

const FILE_CLASS_PREFIX: &str = "ts:";
const PROJECT_REFERENCE_TOOL: &str = "ProjectReference";

#[derive(Default)]
struct PairVerdict {
    covering: BTreeSet<usize>,
    violating: BTreeSet<usize>,
}

struct ProjectReferenceRule {
    covering: BTreeSet<usize>,
    referenced_assemblies: BTreeSet<String>,
}

/// 快照裡的邊界規則整理成「哪一對類別被哪幾條規則檢查、違反了哪幾條」。
/// C# 專案的 `ProjectReference` 也算一條規則：檢查從這個專案到它參考的專案的每一對類別。
#[derive(Default)]
pub struct BoundaryIndex {
    pub rules: Vec<BoundaryRuleSummary>,
    pub configs: Vec<BoundaryConfigSummary>,
    verdicts_by_pair: BTreeMap<(String, String), PairVerdict>,
    reference_rules_by_assembly: BTreeMap<String, ProjectReferenceRule>,
    assemblies_by_class: BTreeMap<String, String>,
}

impl BoundaryIndex {
    #[must_use]
    pub fn new(
        boundary_configs: &[BoundaryConfig],
        (projects, assemblies_by_class): (&[ProjectEntry], BTreeMap<String, String>),
    ) -> Self {
        let mut index = Self {
            assemblies_by_class,
            ..Self::default()
        };

        for config in boundary_configs {
            index.add_config(config);
        }

        for project in projects {
            index.add_project_references(project);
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
            let file_covering = pair_verdict.map_or(&EMPTY_RULES, |found| &found.covering);

            covering_sets.push(
                self.find_reference_covering(from_key, to_key)
                    .unwrap_or(file_covering),
            );
            verdict
                .violated_rules
                .extend(pair_verdict.into_iter().flat_map(|found| &found.violating));
        }

        verdict.rules = merge_covering_rules(&covering_sets);

        verdict
    }

    fn find_reference_covering(&self, from_key: &str, to_key: &str) -> Option<&BTreeSet<usize>> {
        let from_assembly = self.assemblies_by_class.get(from_key)?;
        let to_assembly = self.assemblies_by_class.get(to_key)?;
        let reference_rule = self.reference_rules_by_assembly.get(from_assembly)?;
        let is_referenced = from_assembly != to_assembly
            && reference_rule.referenced_assemblies.contains(to_assembly);

        is_referenced.then_some(&reference_rule.covering)
    }

    fn add_project_references(&mut self, project: &ProjectEntry) {
        let Some(assembly) = &project.assembly else {
            return;
        };

        if project.references.is_empty() {
            return;
        }

        let rule_index = self.rules.len();

        self.configs.push(BoundaryConfigSummary {
            tool: PROJECT_REFERENCE_TOOL.to_owned(),
            path: project.path.clone(),
            status: BoundaryConfigStatus::Read,
            reason: None,
            skipped_rules: Vec::new(),
        });
        self.rules.push(BoundaryRuleSummary {
            tool: PROJECT_REFERENCE_TOOL.to_owned(),
            config: project.path.clone(),
            name: PROJECT_REFERENCE_TOOL.to_owned(),
            comment: Some(format!("{assembly} → {}", project.references.join(", "))),
        });
        self.reference_rules_by_assembly.insert(
            assembly.clone(),
            ProjectReferenceRule {
                covering: BTreeSet::from([rule_index]),
                referenced_assemblies: project.references.iter().cloned().collect(),
            },
        );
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
