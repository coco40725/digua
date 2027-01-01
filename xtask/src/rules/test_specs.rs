use std::collections::BTreeMap;

use crate::parsed_source::ParsedSource;
use crate::source_kind::SourceKind;
use crate::spec_catalog::SpecCatalog;
use crate::spec_example::SpecExample;
use crate::spec_group::SpecGroup;
use crate::spec_label::SpecLabel;
use crate::violation::Violation;

const RULE: &str = "test_specs";
const CHECKED_ROOT: &str = "crates/";
const PLAIN_KINDS: [&str; 3] = ["計算細節", "格式契約", "結構防線"];

/// 測試要寫明功能、規則和例子，或標明它不是規則。
#[must_use]
pub fn collect_violations(source: &ParsedSource, catalog: &SpecCatalog) -> Vec<Violation> {
    if !source.relative_path.starts_with(CHECKED_ROOT) {
        return Vec::new();
    }

    let violations: Vec<Violation> = SpecGroup::collect(source)
        .iter()
        .flat_map(|group| report_group(source, group, catalog))
        .collect();

    if !catalog.is_pending(&source.relative_path) {
        return violations;
    }

    if violations.is_empty() {
        let message = "已經改寫好了，從 docs/test-specs/pending.txt 拿掉".to_owned();

        return vec![Violation::new(RULE, 1, message)];
    }

    Vec::new()
}

/// 同一條規則只能屬於一個功能；回傳掛在好幾個功能底下的規則。
#[must_use]
pub fn list_shared_rules(groups: &[SpecGroup]) -> Vec<String> {
    let mut features_by_rule: BTreeMap<&str, Vec<&str>> = BTreeMap::new();

    for group in groups {
        if let Some(SpecLabel::Rule { feature, rule }) = &group.label {
            features_by_rule.entry(rule).or_default().push(feature);
        }
    }

    features_by_rule
        .into_iter()
        .filter(|(_, features)| features.iter().any(|feature| *feature != features[0]))
        .map(|(rule, _)| rule.to_owned())
        .collect()
}

fn report_group(source: &ParsedSource, group: &SpecGroup, catalog: &SpecCatalog) -> Vec<Violation> {
    let message = match &group.label {
        None => Some(
            "測試要標「功能：」「規則：」兩行，或一行「不是規則：計算細節／格式契約／結構防線」"
                .to_owned(),
        ),
        Some(SpecLabel::Plain(kind)) => (!PLAIN_KINDS.contains(&kind.as_str()))
            .then(|| format!("「不是規則」只有 {}，沒有 `{kind}`", PLAIN_KINDS.join("、"))),
        Some(SpecLabel::Rule { feature, rule }) => {
            describe_rule_problem(source, (feature, rule), catalog)
        }
    };
    let label_violation = message.map(|text| Violation::new(RULE, group.line, text));
    let is_rule = matches!(group.label, Some(SpecLabel::Rule { .. }));
    let example_violations = group
        .examples
        .iter()
        .filter(|_| is_rule)
        .filter_map(report_example);

    label_violation
        .into_iter()
        .chain(example_violations)
        .collect()
}

fn describe_rule_problem(
    source: &ParsedSource,
    (feature, rule): (&str, &str),
    catalog: &SpecCatalog,
) -> Option<String> {
    let Some(folder) = catalog.find_folder(feature) else {
        return Some(format!(
            "功能 `{feature}` 不在 docs/test-specs/features.json"
        ));
    };
    let expected_folder = format!("/tests/specs/{}/", folder.replace('-', "_"));
    let is_misplaced =
        source.kind == SourceKind::Test && !source.relative_path.contains(&expected_folder);

    if is_misplaced {
        return Some(format!("功能 `{feature}` 的測試放在 `{expected_folder}`"));
    }

    (!is_chinese_sentence(rule)).then(|| format!("規則要寫成一句中文，句尾不加句號：`{rule}`"))
}

fn report_example(example: &SpecExample) -> Option<Violation> {
    let is_readable = example.text.as_deref().is_some_and(is_chinese_sentence);
    let message = format!(
        "`{}` 上面要用一行 `///` 寫中文例子，句尾不加句號",
        example.function_name
    );

    (!is_readable).then(|| Violation::new(RULE, example.line, message))
}

fn is_chinese_sentence(text: &str) -> bool {
    let has_chinese = text
        .chars()
        .any(|character| ('\u{4e00}'..='\u{9fff}').contains(&character));

    has_chinese && !text.ends_with('。')
}
