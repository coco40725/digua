use std::collections::BTreeMap;

use digua_core::view::architecture::{
    ComplexityMetric, ComplexityRule, RuleSeverity, SystemRegion,
};

const DOTNET_RULES: &[(&str, ComplexityMetric, u32)] = &[
    ("CA1502", ComplexityMetric::Cyclomatic, 25),
    ("S1541", ComplexityMetric::Cyclomatic, 10),
    ("S3776", ComplexityMetric::Cognitive, 15),
    ("S134", ComplexityMetric::Depth, 3),
    ("S138", ComplexityMetric::FunctionLines, 80),
    ("S104", ComplexityMetric::FileLines, 1000),
    ("S107", ComplexityMetric::Params, 7),
];
const DIAGNOSTIC_PREFIX: &str = "dotnet_diagnostic.";
const SEVERITY_SUFFIX: &str = ".severity";
const WHOLE_PROJECT_SECTIONS: [&str; 5] = ["*", "*.cs", "*.{cs,vb}", "*.{vb,cs}", "*.{cs}"];
const COMMENT_MARKERS: [char; 2] = ['#', ';'];

pub fn parse_editorconfig(
    (tool, config): (&str, &str),
    text: &str,
    thresholds_by_rule: &BTreeMap<String, u32>,
) -> Vec<ComplexityRule> {
    let mut section_files: Vec<String> = Vec::new();
    let mut rules = Vec::new();

    for line in text.lines().map(strip_comment) {
        if let Some(section) = line
            .strip_prefix('[')
            .and_then(|rest| rest.strip_suffix(']'))
        {
            section_files = list_section_files(section);

            continue;
        }

        let found = find_diagnostic(line, &section_files, thresholds_by_rule);

        rules.extend(found.map(|rule| ComplexityRule {
            tool: tool.to_owned(),
            config: config.to_owned(),
            ..rule
        }));
    }

    rules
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

fn strip_comment(line: &str) -> &str {
    let trimmed = line.trim();

    if trimmed.starts_with(COMMENT_MARKERS) {
        return "";
    }

    trimmed
}

fn list_section_files(section: &str) -> Vec<String> {
    if WHOLE_PROJECT_SECTIONS.contains(&section) {
        return Vec::new();
    }

    vec![section.to_owned()]
}

fn find_diagnostic(
    line: &str,
    section_files: &[String],
    thresholds_by_rule: &BTreeMap<String, u32>,
) -> Option<ComplexityRule> {
    let (key, value) = line.split_once('=')?;
    let rule = key
        .trim()
        .strip_prefix(DIAGNOSTIC_PREFIX)?
        .strip_suffix(SEVERITY_SUFFIX)?;
    let (_, metric, default) = DOTNET_RULES.iter().find(|(known, _, _)| *known == rule)?;
    let severity = parse_severity(value.trim());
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
        files: section_files.to_vec(),
    })
}

fn parse_severity(value: &str) -> RuleSeverity {
    match value {
        "error" => RuleSeverity::Error,
        "warning" => RuleSeverity::Warn,
        _ => RuleSeverity::Off,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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

    #[test]
    fn a_rule_set_to_suggestion_for_the_whole_project_is_not_listed() {
        let text = "[*.cs]\ndotnet_diagnostic.CA1502.severity = suggestion\n";

        assert_eq!(
            parse_editorconfig((".editorconfig", ".editorconfig"), text, &BTreeMap::new()),
            Vec::new()
        );
    }
}
