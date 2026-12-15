use std::collections::{BTreeMap, BTreeSet};

use crate::schema::{
    BoundaryCheck, BoundaryConfig, BoundaryConfigStatus, NamespaceRule, NamespaceRuleMode,
    ProjectEntry,
};
use crate::view::architecture::{
    BoundaryConfigSummary, BoundaryRuleSummary, BoundaryVerdict, ClassOrigin,
};

const FILE_CLASS_PREFIX: &str = "ts:";
const PROJECT_REFERENCE_TOOL: &str = "ProjectReference";

#[derive(Default, Clone)]
struct PairVerdict {
    covering: BTreeSet<usize>,
    violating: BTreeSet<usize>,
}

struct ProjectReferenceRule {
    rule_index: usize,
    referenced_assemblies: BTreeSet<String>,
}

struct NamespaceRuleIndex {
    rule_index: usize,
    mode: NamespaceRuleMode,
    from: BTreeSet<String>,
    to: BTreeSet<String>,
}

impl NamespaceRuleIndex {
    fn compute_outcome(&self, from_namespace: &str, to_namespace: &str) -> (bool, bool) {
        if !self.from.contains(from_namespace) {
            return (false, false);
        }

        let is_target = self.to.contains(to_namespace);

        match self.mode {
            NamespaceRuleMode::Forbid => (is_target, is_target),
            NamespaceRuleMode::Only => (true, !is_target),
        }
    }
}

/// 快照裡的邊界規則整理成「哪一對類別被哪幾條規則檢查、違反了哪幾條」。
/// 規則有三種來源：dependency-cruiser 檢查到的 import、C# 專案的 `ProjectReference`、`ArchUnitNET` 和 `NetArchTest` 的 namespace 規則。
#[derive(Default)]
pub struct BoundaryIndex {
    pub rules: Vec<BoundaryRuleSummary>,
    pub configs: Vec<BoundaryConfigSummary>,
    verdicts_by_pair: BTreeMap<(String, String), PairVerdict>,
    reference_rules_by_assembly: BTreeMap<String, ProjectReferenceRule>,
    namespace_rules: Vec<NamespaceRuleIndex>,
    origins_by_class: BTreeMap<String, ClassOrigin>,
}

impl BoundaryIndex {
    #[must_use]
    pub fn new(
        boundary_configs: &[BoundaryConfig],
        (projects, origins_by_class): (&[ProjectEntry], BTreeMap<String, ClassOrigin>),
    ) -> Self {
        let mut index = Self {
            origins_by_class,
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
        let mut covering_sets: Vec<BTreeSet<usize>> = Vec::new();

        for (from_key, to_key) in class_pairs {
            let pair_verdict = self.compute_pair_verdict(from_key, to_key);

            verdict.violated_rules.extend(&pair_verdict.violating);
            covering_sets.push(pair_verdict.covering);
        }

        verdict.rules = merge_covering_rules(&covering_sets);

        verdict
    }

    fn compute_pair_verdict(&self, from_key: &str, to_key: &str) -> PairVerdict {
        let pair_key = (from_key.to_owned(), to_key.to_owned());
        let mut pair_verdict = self
            .verdicts_by_pair
            .get(&pair_key)
            .cloned()
            .unwrap_or_default();
        let origins = (
            self.origins_by_class.get(from_key),
            self.origins_by_class.get(to_key),
        );

        if let (Some(from), Some(to)) = origins {
            pair_verdict
                .covering
                .extend(self.find_reference_rule(from, to));
            self.add_namespace_verdicts((from, to), &mut pair_verdict);
        }

        pair_verdict
    }

    fn find_reference_rule(&self, from: &ClassOrigin, to: &ClassOrigin) -> Option<usize> {
        let reference_rule = self.reference_rules_by_assembly.get(&from.assembly)?;
        let is_referenced = from.assembly != to.assembly
            && reference_rule.referenced_assemblies.contains(&to.assembly);

        is_referenced.then_some(reference_rule.rule_index)
    }

    fn add_namespace_verdicts(
        &self,
        (from, to): (&ClassOrigin, &ClassOrigin),
        verdict: &mut PairVerdict,
    ) {
        let outcomes: Vec<(usize, (bool, bool))> = self
            .namespace_rules
            .iter()
            .map(|rule| {
                let outcome = rule.compute_outcome(&from.namespace, &to.namespace);

                (rule.rule_index, outcome)
            })
            .collect();

        verdict.covering.extend(
            outcomes
                .iter()
                .filter(|(_, (is_checked, _))| *is_checked)
                .map(|(rule_index, _)| *rule_index),
        );
        verdict.violating.extend(
            outcomes
                .iter()
                .filter(|(_, (_, is_violated))| *is_violated)
                .map(|(rule_index, _)| *rule_index),
        );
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
                rule_index,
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
            self.add_namespace_rule(rule_index, rule.namespaces.as_ref());
        }
    }

    fn add_namespace_rule(&mut self, rule_index: usize, namespaces: Option<&NamespaceRule>) {
        let Some(namespaces) = namespaces else {
            return;
        };

        self.namespace_rules.push(NamespaceRuleIndex {
            rule_index,
            mode: namespaces.mode,
            from: namespaces.from.iter().cloned().collect(),
            to: namespaces.to.iter().cloned().collect(),
        });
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

fn merge_covering_rules(covering_sets: &[BTreeSet<usize>]) -> BTreeSet<usize> {
    if covering_sets.is_empty() || covering_sets.iter().any(BTreeSet::is_empty) {
        return BTreeSet::new();
    }

    covering_sets.iter().flatten().copied().collect()
}
