use std::collections::BTreeMap;

use crate::spec_group::SpecGroup;
use crate::spec_label::SpecLabel;

type ExamplesByRule<'groups> = BTreeMap<&'groups str, Vec<&'groups str>>;

/// 把測試排成「功能、規則、例子」三層的 Markdown 清單。
#[must_use]
pub fn render_outline(groups: &[SpecGroup]) -> String {
    let mut rules_by_feature: BTreeMap<&str, ExamplesByRule> = BTreeMap::new();

    for group in groups {
        if let Some(SpecLabel::Rule { feature, rule }) = &group.label {
            rules_by_feature
                .entry(feature)
                .or_default()
                .entry(rule)
                .or_default()
                .extend(list_example_texts(group));
        }
    }

    let sections: Vec<String> = rules_by_feature
        .iter()
        .map(|(feature, rules)| render_feature(feature, rules))
        .collect();

    sections.join("\n")
}

fn list_example_texts(group: &SpecGroup) -> impl Iterator<Item = &str> {
    group
        .examples
        .iter()
        .filter_map(|example| example.text.as_deref())
}

fn render_feature(feature: &str, rules: &ExamplesByRule) -> String {
    let lines: String = rules
        .iter()
        .map(|(rule, examples)| render_rule(rule, examples))
        .collect();

    format!("# {feature}\n\n{lines}")
}

fn render_rule(rule: &str, examples: &[&str]) -> String {
    let lines: Vec<String> = examples
        .iter()
        .map(|example| format!("  - {example}\n"))
        .collect();

    format!("- {rule}\n{}", lines.concat())
}
