use std::collections::BTreeMap;

use digua_core::view::architecture::ComplexityRule;

use crate::dotnet_complexity::{parse_code_metrics, parse_editorconfig};
use crate::lint_complexity::{parse_lint_json, parse_lint_script};
use crate::repo_file::RepoFile;

const CODE_METRICS_NAME: &str = "CodeMetricsConfig.txt";
const ESLINT_JSON_NAMES: [&str; 2] = [".eslintrc.json", ".eslintrc"];
const ESLINT_SCRIPT_PREFIXES: [&str; 2] = ["eslint.config.", ".eslintrc."];
const OXLINT_SUFFIX: &str = ".oxlintrc.json";
const OXLINT_NAME: &str = "oxlintrc.json";
const EDITORCONFIG_NAMES: [&str; 2] = [".editorconfig", ".globalconfig"];
const GLOBALCONFIG_SUFFIX: &str = ".globalconfig";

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
    let name = file.name.as_str();
    let source = (name, file.relative_path.as_str());
    let text = || file.load_text().unwrap_or_default();

    if name.ends_with(OXLINT_SUFFIX) || name == OXLINT_NAME {
        return parse_lint_json(("oxlint", &file.relative_path), &text());
    }

    if ESLINT_JSON_NAMES.contains(&name) {
        return parse_lint_json(("eslint", &file.relative_path), &text());
    }

    if ESLINT_SCRIPT_PREFIXES
        .iter()
        .any(|prefix| name.starts_with(prefix))
    {
        return parse_lint_script(("eslint", &file.relative_path), &text());
    }

    if EDITORCONFIG_NAMES.contains(&name) || name.ends_with(GLOBALCONFIG_SUFFIX) {
        return parse_editorconfig(source, &text(), thresholds_by_rule);
    }

    Vec::new()
}
