use std::collections::BTreeMap;

use digua_core::view::architecture::ComplexityRule;

use crate::dotnet_complexity::{parse_code_metrics, parse_editorconfig};
use crate::lint_complexity::{parse_lint_json, parse_lint_script};
use crate::lint_config_file::LintConfigFile;
use crate::repo_file::RepoFile;

const CODE_METRICS_NAME: &str = "CodeMetricsConfig.txt";

pub fn load_complexity_rules(files: &[RepoFile]) -> Vec<ComplexityRule> {
    let thresholds_by_rule = files
        .iter()
        .filter(|file| file.name == CODE_METRICS_NAME)
        .filter_map(RepoFile::load_text)
        .flat_map(|text| parse_code_metrics(&text))
        .collect::<BTreeMap<String, u32>>();
    let mut rules: Vec<ComplexityRule> = files
        .iter()
        .flat_map(|file| read_file_rules(file, &thresholds_by_rule))
        .collect();

    rules.sort();
    rules.dedup();

    rules
}

fn read_file_rules(
    file: &RepoFile,
    thresholds_by_rule: &BTreeMap<String, u32>,
) -> Vec<ComplexityRule> {
    let Some(kind) = LintConfigFile::find(&file.name) else {
        return Vec::new();
    };
    let text = file.load_text().unwrap_or_default();
    let config = file.relative_path.as_str();

    match kind {
        LintConfigFile::OxlintJson => parse_lint_json(("oxlint", config), &text),
        LintConfigFile::EslintJson => parse_lint_json(("eslint", config), &text),
        LintConfigFile::EslintScript => parse_lint_script(("eslint", config), &text),
        LintConfigFile::Editorconfig => {
            parse_editorconfig((&file.name, config), &text, thresholds_by_rule)
        }
    }
}
