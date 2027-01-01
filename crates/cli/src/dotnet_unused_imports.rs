use digua_core::view::architecture::{RuleSeverity, SystemRegion, UnusedImportRule};

use crate::editorconfig_text::list_diagnostic_settings;

const UNUSED_USING_RULE: &str = "IDE0005";
const ENFORCE_STYLE_PROPERTY: &str = "EnforceCodeStyleInBuild";
const DOCUMENTATION_PROPERTY: &str = "GenerateDocumentationFile";

pub fn parse_editorconfig(
    (tool, config): (&str, &str),
    text: &str,
    (enforced_in_build, documentation_file): (bool, bool),
) -> Vec<UnusedImportRule> {
    list_diagnostic_settings(text)
        .into_iter()
        .filter(|(rule, severity, files)| {
            rule == UNUSED_USING_RULE && (*severity != RuleSeverity::Off || !files.is_empty())
        })
        .map(|(rule, severity, files)| UnusedImportRule {
            region: SystemRegion::Backend,
            tool: tool.to_owned(),
            config: config.to_owned(),
            rule,
            severity,
            preset: None,
            enforced_in_build,
            documentation_file,
            files,
        })
        .collect()
}

pub fn parse_build_settings(text: &str) -> (bool, bool) {
    (
        is_property_true(text, ENFORCE_STYLE_PROPERTY),
        is_property_true(text, DOCUMENTATION_PROPERTY),
    )
}

fn is_property_true(text: &str, property: &str) -> bool {
    let opening = format!("<{property}>");
    let closing = format!("</{property}>");

    text.match_indices(&opening).any(|(start, _)| {
        let value_start = start + opening.len();

        text[value_start..]
            .split_once(&closing)
            .is_some_and(|(value, _)| value.trim().eq_ignore_ascii_case("true"))
    })
}

/// 功能：程式碼規則
/// 規則：C# 看 `IDE0005` 的設定，並標出 build 時有沒有強制檢查
#[cfg(test)]
mod unused_usings_tests {
    use super::*;

    /// 整個專案設成警告，`Migrations` 關掉，並標出 build 會不會檢查
    #[test]
    fn editorconfig_reads_ide0005_and_carries_the_build_settings() {
        let text = "[*.cs]\ndotnet_diagnostic.IDE0005.severity = warning\ndotnet_diagnostic.CA1502.severity = error\n[Migrations/**.cs]\ndotnet_diagnostic.IDE0005.severity = none\n";
        let rules = parse_editorconfig((".editorconfig", "src/.editorconfig"), text, (true, false));
        let described: Vec<String> = rules
            .iter()
            .map(|rule| {
                format!(
                    "{} {:?} build={} doc={} {:?}",
                    rule.rule,
                    rule.severity,
                    rule.enforced_in_build,
                    rule.documentation_file,
                    rule.files
                )
            })
            .collect();

        assert_eq!(
            described,
            [
                "IDE0005 Warn build=true doc=false []",
                "IDE0005 Off build=true doc=false [\"Migrations/**.cs\"]",
            ]
        );
    }

    /// 只設成建議就不列
    #[test]
    fn ide0005_set_to_suggestion_for_the_whole_project_is_not_listed() {
        let text = "[*]\ndotnet_diagnostic.IDE0005.severity = suggestion\n";

        assert_eq!(
            parse_editorconfig((".editorconfig", ".editorconfig"), text, (true, true)),
            Vec::new()
        );
    }

    /// `EnforceCodeStyleInBuild` 和 `GenerateDocumentationFile` 都設成 `true`，兩個都算有開
    #[test]
    fn build_settings_read_enforce_code_style_and_documentation_file() {
        let props = "<Project><PropertyGroup>\n  <EnforceCodeStyleInBuild> True </EnforceCodeStyleInBuild>\n  <GenerateDocumentationFile>true</GenerateDocumentationFile>\n</PropertyGroup></Project>";

        assert_eq!(parse_build_settings(props), (true, true));
    }

    /// 設成 `false` 或沒寫，都不算有開
    #[test]
    fn build_settings_set_to_false_do_not_count() {
        let project = "<Project><PropertyGroup><EnforceCodeStyleInBuild>false</EnforceCodeStyleInBuild><Nullable>enable</Nullable></PropertyGroup></Project>";

        assert_eq!(parse_build_settings(project), (false, false));
    }
}
