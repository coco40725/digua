use std::collections::BTreeMap;

use digua_core::view::architecture::{
    ComplexityMetric, ComplexityRule, RuleSeverity, SystemRegion,
};

use crate::editorconfig_text::{list_diagnostic_settings, strip_comment};

const DOTNET_RULES: &[(&str, ComplexityMetric, u32)] = &[
    ("CA1502", ComplexityMetric::Cyclomatic, 25),
    ("S1541", ComplexityMetric::Cyclomatic, 10),
    ("S3776", ComplexityMetric::Cognitive, 15),
    ("S134", ComplexityMetric::Depth, 3),
    ("S138", ComplexityMetric::FunctionLines, 80),
    ("S104", ComplexityMetric::FileLines, 1000),
    ("S107", ComplexityMetric::Params, 7),
];

pub fn parse_editorconfig(
    (tool, config): (&str, &str),
    text: &str,
    thresholds_by_rule: &BTreeMap<String, u32>,
) -> Vec<ComplexityRule> {
    list_diagnostic_settings(text)
        .into_iter()
        .filter_map(|(rule, severity, files)| {
            create_rule((&rule, severity), files, thresholds_by_rule)
        })
        .map(|rule| ComplexityRule {
            tool: tool.to_owned(),
            config: config.to_owned(),
            ..rule
        })
        .collect()
}

pub fn parse_code_metrics(text: &str) -> BTreeMap<String, u32> {
    let mut thresholds_by_rule = BTreeMap::new();

    for line in text.lines().map(strip_comment) {
        let Some((key, value)) = line.split_once(':') else {
            continue;
        };
        let rule = key.split('(').next().unwrap_or(key).trim();
        let threshold = value.trim().parse::<u32>().ok();

        if let Some(threshold) = threshold {
            thresholds_by_rule
                .entry(rule.to_owned())
                .or_insert(threshold);
        }
    }

    thresholds_by_rule
}

fn create_rule(
    (rule, severity): (&str, RuleSeverity),
    section_files: Vec<String>,
    thresholds_by_rule: &BTreeMap<String, u32>,
) -> Option<ComplexityRule> {
    let (_, metric, default) = DOTNET_RULES.iter().find(|(known, _, _)| *known == rule)?;
    let configured = thresholds_by_rule.get(rule).copied();
    let is_on = severity != RuleSeverity::Off;

    if !is_on && section_files.is_empty() {
        return None;
    }

    Some(ComplexityRule {
        region: SystemRegion::Backend,
        tool: String::new(),
        config: String::new(),
        rule: rule.to_owned(),
        metric: *metric,
        severity,
        threshold: is_on.then(|| configured.unwrap_or(*default)),
        default_threshold: is_on && configured.is_none(),
        files: section_files,
    })
}

/// 功能：程式碼規則
/// 規則：從 `.editorconfig` 讀 C# 的規則，上限取自程式碼度量設定
#[cfg(test)]
mod dotnet_limits_tests {
    use super::*;

    /// `CA1502` 上限 12，`S3776` 用預設的 15，`tests` 資料夾關掉
    #[test]
    fn editorconfig_reads_severities_and_takes_thresholds_from_code_metrics() {
        let thresholds = parse_code_metrics("# limits\nCA1502(Method): 12\nCA1505: 20\n");
        let text = "root = true\n[*.cs]\ndotnet_diagnostic.CA1502.severity = error\ndotnet_diagnostic.S3776.severity = warning\ndotnet_diagnostic.CA1822.severity = error\n[tests/**.cs]\ndotnet_diagnostic.S3776.severity = none\n";
        let rules = parse_editorconfig(
            (".editorconfig", "backend/.editorconfig"),
            text,
            &thresholds,
        );
        let described: Vec<String> = rules
            .iter()
            .map(|rule| {
                format!(
                    "{} {:?} {:?} default={} {:?}",
                    rule.rule, rule.severity, rule.threshold, rule.default_threshold, rule.files
                )
            })
            .collect();

        assert_eq!(
            described,
            [
                "CA1502 Error Some(12) default=false []",
                "S3776 Warn Some(15) default=true []",
                "S3776 Off None default=false [\"tests/**.cs\"]",
            ]
        );
    }

    /// 只設成建議的規則不列
    #[test]
    fn a_rule_set_to_suggestion_for_the_whole_project_is_not_listed() {
        let text = "[*.cs]\ndotnet_diagnostic.CA1502.severity = suggestion\n";

        assert_eq!(
            parse_editorconfig((".editorconfig", ".editorconfig"), text, &BTreeMap::new()),
            Vec::new()
        );
    }
}
