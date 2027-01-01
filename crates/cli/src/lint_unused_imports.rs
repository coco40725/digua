use digua_core::view::architecture::{RuleSeverity, SystemRegion, UnusedImportRule};
use serde_json::Value;

use crate::lint_config_text::{
    find_script_values, list_rule_blocks, parse_lint_document, parse_script_value, parse_severity,
    strip_core_prefix,
};
use crate::lint_script_scope::find_script_files;

const UNUSED_IMPORT_RULES: [&str; 3] = [
    "no-unused-vars",
    "@typescript-eslint/no-unused-vars",
    "unused-imports/no-unused-imports",
];
const PRESET_RULE: &str = "@typescript-eslint/no-unused-vars";
const PLUGIN_PRESET_PREFIX: &str = "plugin:@typescript-eslint/";
const PLUGIN_PRESETS: [&str; 6] = [
    "recommended",
    "recommended-type-checked",
    "recommended-requiring-type-checking",
    "strict",
    "strict-type-checked",
    "all",
];
const FLAT_PRESET_OWNERS: [&str; 2] = ["tseslint", "typescripteslint"];
const FLAT_PRESETS: [&str; 5] = [
    "recommended",
    "recommendedTypeChecked",
    "strict",
    "strictTypeChecked",
    "all",
];
const FLAT_PRESET_MARKER: &str = ".configs.";
const TSC_RULE: &str = "noUnusedLocals";

pub fn parse_lint_json(source: (&str, &str), text: &str) -> Vec<UnusedImportRule> {
    let Some(document) = parse_lint_document(text) else {
        return Vec::new();
    };
    let explicit_rules = list_rule_blocks(&document)
        .into_iter()
        .flat_map(|(files, rules)| list_rule_entries(rules, &files))
        .collect();
    let preset = find_extends_preset(&document["extends"]);

    compose_rules(source, explicit_rules, preset)
}

pub fn parse_lint_script(source: (&str, &str), text: &str) -> Vec<UnusedImportRule> {
    let explicit_rules = UNUSED_IMPORT_RULES
        .iter()
        .flat_map(|name| {
            find_script_values(text, name)
                .into_iter()
                .map(move |found| ((*name).to_owned(), found))
        })
        .filter_map(|(name, (position, literal))| {
            let severity = parse_severity(&parse_script_value(&literal)?)?;

            Some((find_script_files(text, position), name, severity))
        })
        .collect();
    let preset = find_flat_preset(text).or_else(|| find_plugin_preset(text));

    compose_rules(source, explicit_rules, preset)
}

pub fn parse_tsconfig(config: &str, text: &str) -> Vec<UnusedImportRule> {
    let Some(document) = parse_lint_document(text) else {
        return Vec::new();
    };

    if document["compilerOptions"][TSC_RULE] != Value::Bool(true) {
        return Vec::new();
    }

    vec![create_rule(
        ("tsc", config),
        (TSC_RULE, RuleSeverity::Error),
        Vec::new(),
    )]
}

pub fn create_knip_rule(config: &str) -> UnusedImportRule {
    create_rule(("knip", config), ("knip", RuleSeverity::Error), Vec::new())
}

fn list_rule_entries(rules: &Value, files: &[String]) -> Vec<(Vec<String>, String, RuleSeverity)> {
    rules
        .as_object()
        .into_iter()
        .flatten()
        .filter_map(|(name, value)| {
            let rule = strip_core_prefix(name);

            UNUSED_IMPORT_RULES
                .contains(&rule)
                .then(|| Some((files.to_vec(), rule.to_owned(), parse_severity(value)?)))
                .flatten()
        })
        .collect()
}

fn compose_rules(
    source: (&str, &str),
    explicit_rules: Vec<(Vec<String>, String, RuleSeverity)>,
    preset: Option<String>,
) -> Vec<UnusedImportRule> {
    let sets_preset_rule = explicit_rules
        .iter()
        .any(|(files, rule, _)| files.is_empty() && rule == PRESET_RULE);
    let preset_rule = preset
        .filter(|_| !sets_preset_rule)
        .map(|name| UnusedImportRule {
            preset: Some(name),
            ..create_rule(source, (PRESET_RULE, RuleSeverity::Error), Vec::new())
        });
    let listed_rules = explicit_rules
        .into_iter()
        .filter(|(files, _, severity)| *severity != RuleSeverity::Off || !files.is_empty())
        .map(|(files, rule, severity)| create_rule(source, (&rule, severity), files));

    listed_rules.chain(preset_rule).collect()
}

fn create_rule(
    (tool, config): (&str, &str),
    (rule, severity): (&str, RuleSeverity),
    files: Vec<String>,
) -> UnusedImportRule {
    UnusedImportRule {
        region: SystemRegion::Frontend,
        tool: tool.to_owned(),
        config: config.to_owned(),
        rule: rule.to_owned(),
        severity,
        preset: None,
        enforced_in_build: false,
        documentation_file: false,
        files,
    }
}

fn find_extends_preset(extends: &Value) -> Option<String> {
    let names = match extends {
        Value::String(name) => vec![name.as_str()],
        Value::Array(names) => names.iter().filter_map(Value::as_str).collect(),
        _ => Vec::new(),
    };

    names
        .into_iter()
        .find(|name| is_plugin_preset(name))
        .map(str::to_owned)
}

fn is_plugin_preset(name: &str) -> bool {
    name.strip_prefix(PLUGIN_PRESET_PREFIX)
        .is_some_and(|preset| PLUGIN_PRESETS.contains(&preset))
}

fn find_plugin_preset(text: &str) -> Option<String> {
    PLUGIN_PRESETS.iter().find_map(|preset| {
        let name = format!("{PLUGIN_PRESET_PREFIX}{preset}");
        let is_quoted = ["'", "\"", "`"]
            .iter()
            .any(|quote| text.contains(&format!("{quote}{name}{quote}")));

        is_quoted.then_some(name)
    })
}

fn find_flat_preset(text: &str) -> Option<String> {
    text.match_indices(FLAT_PRESET_MARKER)
        .find_map(|(start, _)| {
            let owner = read_identifier_before(&text[..start]);
            let preset = read_identifier_after(&text[start + FLAT_PRESET_MARKER.len()..]);
            let normalized_owner = owner.replace('_', "").to_ascii_lowercase();
            let is_preset = FLAT_PRESET_OWNERS.contains(&normalized_owner.as_str())
                && FLAT_PRESETS.contains(&preset);

            is_preset.then(|| format!("{owner}{FLAT_PRESET_MARKER}{preset}"))
        })
}

fn read_identifier_before(text: &str) -> &str {
    let start = text
        .char_indices()
        .rev()
        .take_while(|(_, character)| is_identifier_char(*character))
        .last()
        .map_or(text.len(), |(index, _)| index);

    &text[start..]
}

fn read_identifier_after(text: &str) -> &str {
    let end = text
        .char_indices()
        .find(|(_, character)| !is_identifier_char(*character))
        .map_or(text.len(), |(index, _)| index);

    &text[..end]
}

fn is_identifier_char(character: char) -> bool {
    character.is_ascii_alphanumeric() || character == '_' || character == '$'
}

#[cfg(test)]
fn describe(rules: &[UnusedImportRule]) -> Vec<String> {
    rules
        .iter()
        .map(|rule| {
            format!(
                "{} {} {:?} {:?} {:?}",
                rule.tool, rule.rule, rule.severity, rule.preset, rule.files
            )
        })
        .collect()
}

/// 功能：程式碼規則
/// 規則：從 ESLint、oxlint 設定找出管沒用到 import 的規則，整份關掉的不列
#[cfg(test)]
mod unused_import_rules_tests {
    use super::*;

    /// 一條只警告、一條會擋下，`*.test.ts` 關掉其中一條
    #[test]
    fn json_config_reads_unused_import_rules_in_root_and_overrides() {
        let text = r#"{
          // oxlint
          "rules": {
            "eslint/no-unused-vars": "warn",
            "unused-imports/no-unused-imports": 2,
            "no-console": "error",
          },
          "overrides": [
            { "files": ["**/*.test.ts"], "rules": { "no-unused-vars": "off" } }
          ]
        }"#;
        let rules = parse_lint_json(("oxlint", "web/.oxlintrc.json"), text);

        assert_eq!(
            describe(&rules),
            [
                "oxlint no-unused-vars Warn None []",
                "oxlint unused-imports/no-unused-imports Error None []",
                "oxlint no-unused-vars Off None [\"**/*.test.ts\"]",
            ]
        );
    }

    /// JS 寫的設定，自己寫的規則和套用的現成規則組都讀得到；用變數的不列
    #[test]
    fn script_config_reads_explicit_rules_and_flat_presets() {
        let text = "export default tseslint.config(js.configs.recommended, ...tseslint.configs.recommendedTypeChecked, { rules: { 'unused-imports/no-unused-imports': 'error', 'no-unused-vars': LEVEL } });";
        let rules = parse_lint_script(("eslint", "eslint.config.js"), text);

        assert_eq!(
            describe(&rules),
            [
                "eslint unused-imports/no-unused-imports Error None []",
                "eslint @typescript-eslint/no-unused-vars Error Some(\"tseslint.configs.recommendedTypeChecked\") []",
            ]
        );
    }

    /// 整份設定關掉 `no-unused-vars`，就不列
    #[test]
    fn a_rule_turned_off_for_the_whole_config_is_not_listed() {
        let text = r#"{"rules": {"no-unused-vars": "off", "max-depth": "error"}}"#;

        assert_eq!(
            parse_lint_json(("eslint", ".eslintrc.json"), text),
            Vec::new()
        );
    }
}

/// 功能：程式碼規則
/// 規則：套用的現成規則組有開這條規則也算，自己另外設定時以自己的為準
#[cfg(test)]
mod preset_rules_tests {
    use super::*;

    /// 套用 `plugin:@typescript-eslint/strict`，算有開，並寫出是哪一組
    #[test]
    fn json_extends_with_the_typescript_eslint_preset_counts_as_the_preset_rule() {
        let text = r#"{"extends": ["eslint:recommended", "plugin:@typescript-eslint/strict"]}"#;
        let rules = parse_lint_json(("eslint", ".eslintrc.json"), text);

        assert_eq!(
            describe(&rules),
            [
                "eslint @typescript-eslint/no-unused-vars Error Some(\"plugin:@typescript-eslint/strict\") []"
            ]
        );
    }

    /// 舊式 `.eslintrc.cjs` 套用 `recommended` 也算
    #[test]
    fn legacy_script_config_reads_the_plugin_preset_in_extends() {
        let text = "module.exports = { extends: ['plugin:@typescript-eslint/recommended'] };";
        let rules = parse_lint_script(("eslint", ".eslintrc.cjs"), text);

        assert_eq!(
            describe(&rules),
            [
                "eslint @typescript-eslint/no-unused-vars Error Some(\"plugin:@typescript-eslint/recommended\") []"
            ]
        );
    }

    /// 套用了規則組，但自己把這條關掉，就算沒開
    #[test]
    fn an_explicit_setting_replaces_the_preset_rule() {
        let text = r#"{"extends": "plugin:@typescript-eslint/recommended", "rules": {"@typescript-eslint/no-unused-vars": "off"}}"#;

        assert_eq!(
            parse_lint_json(("eslint", ".eslintrc.json"), text),
            Vec::new()
        );
    }

    /// JS 寫的設定套用了規則組，只對 `*.test.ts` 關掉：整個專案仍算有開
    #[test]
    fn script_config_turned_off_in_tests_keeps_the_preset_rule() {
        let text = "export default [...tseslint.configs.recommended, { files: ['**/*.test.ts'], rules: { '@typescript-eslint/no-unused-vars': 'off' } }];";

        assert_eq!(
            describe(&parse_lint_script(("eslint", "eslint.config.js"), text)),
            [
                "eslint @typescript-eslint/no-unused-vars Off None [\"**/*.test.ts\"]",
                "eslint @typescript-eslint/no-unused-vars Error Some(\"tseslint.configs.recommended\") []",
            ]
        );
    }

    /// JS 寫的設定套用了規則組，但對所有 `.ts` 檔關掉：算沒開
    #[test]
    fn script_config_turned_off_in_every_source_replaces_the_preset_rule() {
        let text = "export default [...tseslint.configs.recommended, { files: ['**/*.ts'], rules: { '@typescript-eslint/no-unused-vars': 'off' } }];";

        assert_eq!(
            parse_lint_script(("eslint", "eslint.config.js"), text),
            Vec::new()
        );
    }

    /// 套用 `eslint-recommended` 不算，它沒開這條
    #[test]
    fn eslint_only_preset_without_unused_vars_is_not_a_preset_rule() {
        let text = r#"{"extends": ["plugin:@typescript-eslint/eslint-recommended"]}"#;

        assert_eq!(
            parse_lint_json(("eslint", ".eslintrc.json"), text),
            Vec::new()
        );
    }

    /// 套用 `recommendedTypeCheckedOnly` 和 `stylistic` 也不算
    #[test]
    fn script_config_ignores_presets_that_do_not_turn_on_unused_vars() {
        let text = "export default [js.configs.recommended, ...tseslint.configs.recommendedTypeCheckedOnly, ...tseslint.configs.stylistic];";

        assert_eq!(
            parse_lint_script(("eslint", "eslint.config.js"), text),
            Vec::new()
        );
    }
}

/// 功能：程式碼規則
/// 規則：TypeScript 開了 `noUnusedLocals` 才算有檢查
#[cfg(test)]
mod unused_locals_tests {
    use super::*;

    /// `tsconfig.app.json` 設成 `true`，列為會擋下的規則
    #[test]
    fn tsconfig_with_no_unused_locals_is_a_tsc_rule() {
        let text = "{\n  // strict\n  \"compilerOptions\": { \"strict\": true, \"noUnusedLocals\": true, },\n}";

        assert_eq!(
            describe(&parse_tsconfig("web/tsconfig.app.json", text)),
            ["tsc noUnusedLocals Error None []"]
        );
    }

    /// 設成 `false`，就不列
    #[test]
    fn tsconfig_without_no_unused_locals_has_no_rule() {
        let text = r#"{"compilerOptions": {"noUnusedLocals": false, "noUnusedParameters": true}}"#;

        assert_eq!(parse_tsconfig("tsconfig.json", text), Vec::new());
    }
}
