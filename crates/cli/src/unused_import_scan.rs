use digua_core::view::architecture::UnusedImportRule;

use crate::dotnet_unused_imports::{parse_build_settings, parse_editorconfig};
use crate::lint_config_file::LintConfigFile;
use crate::lint_unused_imports::{
    create_knip_rule, parse_lint_json, parse_lint_script, parse_tsconfig,
};
use crate::repo_file::RepoFile;

const BUILD_PROPS_NAME: &str = "Directory.Build.props";
const PROJECT_SUFFIX: &str = ".csproj";
const TSCONFIG_PREFIX: &str = "tsconfig";
const JSON_SUFFIX: &str = ".json";
const KNIP_NAMES: [&str; 6] = [
    "knip.json",
    "knip.jsonc",
    ".knip.json",
    ".knip.jsonc",
    "knip.ts",
    "knip.js",
];
const KNIP_SCRIPT_PREFIX: &str = "knip.config.";

pub fn load_unused_import_rules(files: &[RepoFile]) -> Vec<UnusedImportRule> {
    let build_settings = load_build_settings(files);
    let mut rules: Vec<UnusedImportRule> = files
        .iter()
        .flat_map(|file| read_file_rules(file, build_settings))
        .collect();

    rules.sort();
    rules.dedup();

    rules
}

fn load_build_settings(files: &[RepoFile]) -> (bool, bool) {
    files
        .iter()
        .filter(|file| file.name == BUILD_PROPS_NAME || file.name.ends_with(PROJECT_SUFFIX))
        .filter_map(RepoFile::load_text)
        .map(|text| parse_build_settings(&text))
        .fold(
            (false, false),
            |(enforced, documented), (file_enforced, file_documented)| {
                (enforced || file_enforced, documented || file_documented)
            },
        )
}

fn read_file_rules(file: &RepoFile, build_settings: (bool, bool)) -> Vec<UnusedImportRule> {
    let name = file.name.as_str();
    let config = file.relative_path.as_str();

    if KNIP_NAMES.contains(&name) || name.starts_with(KNIP_SCRIPT_PREFIX) {
        return vec![create_knip_rule(config)];
    }

    if name.starts_with(TSCONFIG_PREFIX) && name.ends_with(JSON_SUFFIX) {
        return parse_tsconfig(config, &file.load_text().unwrap_or_default());
    }

    let Some(kind) = LintConfigFile::find(name) else {
        return Vec::new();
    };
    let text = file.load_text().unwrap_or_default();

    match kind {
        LintConfigFile::OxlintJson => parse_lint_json(("oxlint", config), &text),
        LintConfigFile::EslintJson => parse_lint_json(("eslint", config), &text),
        LintConfigFile::EslintScript => parse_lint_script(("eslint", config), &text),
        LintConfigFile::Editorconfig => parse_editorconfig((name, config), &text, build_settings),
    }
}

/// 功能：程式碼規則
/// 規則：repo 裡有 knip 的設定檔，就列出 knip
#[cfg(test)]
mod knip_config_tests {
    use super::*;

    /// `frontend/knip.json` 和 `knip.config.ts` 各列一條；名字相近的 `knip-notes.json` 不算
    #[test]
    fn every_knip_config_is_listed_once() {
        let workspace = tempfile::tempdir().unwrap();
        let frontend = workspace.path().join("frontend");

        std::fs::create_dir_all(&frontend).unwrap();
        std::fs::write(frontend.join("knip.json"), "{}").unwrap();
        std::fs::write(frontend.join("knip-notes.json"), "{}").unwrap();
        std::fs::write(workspace.path().join("knip.config.ts"), "").unwrap();

        let files = RepoFile::list(workspace.path());
        let rules = load_unused_import_rules(&files);
        let listed: Vec<(&str, &str)> = rules
            .iter()
            .map(|rule| (rule.tool.as_str(), rule.config.as_str()))
            .collect();

        assert_eq!(
            listed,
            [("knip", "frontend/knip.json"), ("knip", "knip.config.ts")]
        );
    }
}
