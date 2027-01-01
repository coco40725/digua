use digua_core::view::architecture::{
    ComplexityMetric, ComplexityRule, RuleSeverity, SystemRegion,
};
use serde_json::Value;

use crate::lint_config_text::{
    find_script_values, list_rule_blocks, parse_lint_document, parse_script_value, parse_severity,
    strip_core_prefix,
};
use crate::lint_script_scope::find_script_files;

const LINT_RULES: &[(&str, ComplexityMetric, u32)] = &[
    ("complexity", ComplexityMetric::Cyclomatic, 20),
    (
        "sonarjs/cognitive-complexity",
        ComplexityMetric::Cognitive,
        15,
    ),
    ("max-depth", ComplexityMetric::Depth, 4),
    ("max-statements", ComplexityMetric::Statements, 10),
    (
        "max-lines-per-function",
        ComplexityMetric::FunctionLines,
        50,
    ),
    ("max-lines", ComplexityMetric::FileLines, 300),
    ("max-params", ComplexityMetric::Params, 3),
];
const THRESHOLD_KEYS: [&str; 2] = ["max", "maximum"];

pub fn parse_lint_json((tool, config): (&str, &str), text: &str) -> Vec<ComplexityRule> {
    let Some(document) = parse_lint_document(text) else {
        return Vec::new();
    };

    list_rule_blocks(&document)
        .into_iter()
        .flat_map(|(files, rules)| list_rule_entries(rules, &files, (tool, config)))
        .collect()
}

pub fn parse_lint_script((tool, config): (&str, &str), text: &str) -> Vec<ComplexityRule> {
    LINT_RULES
        .iter()
        .flat_map(|(name, _, _)| {
            find_script_values(text, name)
                .into_iter()
                .map(move |found| (*name, found))
        })
        .filter_map(|(name, (position, literal))| {
            let value = parse_script_value(&literal)?;
            let files = find_script_files(text, position);

            create_rule((tool, config), (name, &value), &files)
        })
        .collect()
}

fn list_rule_entries(rules: &Value, files: &[String], source: (&str, &str)) -> Vec<ComplexityRule> {
    rules
        .as_object()
        .into_iter()
        .flatten()
        .filter_map(|(name, value)| create_rule(source, (name, value), files))
        .collect()
}

fn create_rule(
    (tool, config): (&str, &str),
    (name, value): (&str, &Value),
    files: &[String],
) -> Option<ComplexityRule> {
    let rule = strip_core_prefix(name);
    let (_, metric, default) = LINT_RULES.iter().find(|(known, _, _)| *known == rule)?;
    let severity = parse_severity(value)?;
    let threshold = (severity != RuleSeverity::Off).then(|| parse_threshold(value));

    if severity == RuleSeverity::Off && files.is_empty() {
        return None;
    }

    Some(ComplexityRule {
        region: SystemRegion::Frontend,
        tool: tool.to_owned(),
        config: config.to_owned(),
        rule: rule.to_owned(),
        metric: *metric,
        severity,
        threshold: threshold.map(|found| found.unwrap_or(*default)),
        default_threshold: threshold.is_some_and(|found| found.is_none()),
        files: files.to_vec(),
    })
}

fn parse_threshold(value: &Value) -> Option<u32> {
    let option = value.as_array()?.get(1)?;
    let number = match option {
        Value::Object(fields) => THRESHOLD_KEYS.iter().find_map(|key| fields.get(*key))?,
        other => other,
    };

    u32::try_from(number.as_u64()?).ok()
}

/// 功能：程式碼規則
/// 規則：從 ESLint、oxlint 設定讀出上限、超過會擋下還是警告，以及例外的檔案；整份關掉的不列
#[cfg(test)]
mod lint_limits_tests {
    use super::*;

    const OXLINT: &str = r#"{
      // complexity limits
      "rules": {
        "sonarjs/cognitive-complexity": ["error", 15],
        "max-lines-per-function": ["error", { "max": 50, "skipBlankLines": true }],
        "eslint/max-depth": "warn",
        "no-console": "error",
      },
      "overrides": [
        { "files": ["**/*.tsx"], "rules": { "max-lines-per-function": ["error", { "max": 80 }] } },
        { "files": ["**/*.test.ts", "scripts/**"], "rules": { "sonarjs/cognitive-complexity": "off" } }
      ]
    }"#;

    /// 函式最多 50 行，`*.tsx` 放寬到 80 行，測試檔不檢查認知複雜度；沒寫數字就用工具的預設值
    #[test]
    fn json_config_reads_thresholds_overrides_and_exemptions() {
        let rules = parse_lint_json(("oxlint", "frontend/.oxlintrc.json"), OXLINT);

        assert_eq!(
            describe(&rules),
            [
                "max-depth Warn Some(4) default=true []",
                "max-lines-per-function Error Some(50) default=false []",
                "sonarjs/cognitive-complexity Error Some(15) default=false []",
                "max-lines-per-function Error Some(80) default=false [\"**/*.tsx\"]",
                "sonarjs/cognitive-complexity Off None default=false [\"**/*.test.ts\", \"scripts/**\"]",
            ]
        );
    }

    /// 整份設定都關掉的規則不會出現
    #[test]
    fn a_rule_turned_off_for_the_whole_config_is_not_listed() {
        let rules = parse_lint_json(
            ("eslint", ".eslintrc.json"),
            r#"{"rules": {"complexity": "off"}}"#,
        );

        assert_eq!(rules, Vec::new());
    }

    /// JS 寫的設定，寫死的數字讀得到；用變數的不列
    #[test]
    fn script_config_reads_literal_rule_values_with_bare_or_quoted_names() {
        let text = "export default [{ rules: { complexity: ['error', { max: 12 }], 'max-depth': [2, 3], 'max-params': LIMIT } }];";
        let rules = parse_lint_script(("eslint", "eslint.config.js"), text);

        assert_eq!(
            describe(&rules),
            [
                "complexity Error Some(12) default=false []",
                "max-depth Error Some(3) default=false []",
            ]
        );
    }

    /// JS 寫的設定只對 `*.test.ts` 關掉巢狀深度：整份的上限照列，測試檔那一條另外列
    #[test]
    fn script_config_keeps_the_limit_when_only_tests_turn_it_off() {
        let text = "export default [{ rules: { 'max-depth': ['error', 3] } }, { files: ['**/*.test.ts'], rules: { 'max-depth': 'off' } }];";
        let rules = parse_lint_script(("eslint", "eslint.config.js"), text);

        assert_eq!(
            describe(&rules),
            [
                "max-depth Error Some(3) default=false []",
                "max-depth Off None default=false [\"**/*.test.ts\"]",
            ]
        );
    }

    fn describe(rules: &[ComplexityRule]) -> Vec<String> {
        rules
            .iter()
            .map(|rule| {
                format!(
                    "{} {:?} {:?} default={} {:?}",
                    rule.rule, rule.severity, rule.threshold, rule.default_threshold, rule.files
                )
            })
            .collect()
    }
}
