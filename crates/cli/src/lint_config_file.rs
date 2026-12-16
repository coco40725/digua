const ESLINT_JSON_NAMES: [&str; 2] = [".eslintrc.json", ".eslintrc"];
const ESLINT_SCRIPT_PREFIXES: [&str; 2] = ["eslint.config.", ".eslintrc."];
const OXLINT_SUFFIX: &str = ".oxlintrc.json";
const OXLINT_NAME: &str = "oxlintrc.json";
const EDITORCONFIG_NAMES: [&str; 2] = [".editorconfig", ".globalconfig"];
const GLOBALCONFIG_SUFFIX: &str = ".globalconfig";

/// 從檔名認出來的 lint 設定檔種類：oxlint、ESLint 的 JSON 或 JS 設定、`.editorconfig`／`.globalconfig`。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LintConfigFile {
    OxlintJson,
    EslintJson,
    EslintScript,
    Editorconfig,
}

impl LintConfigFile {
    pub fn find(name: &str) -> Option<Self> {
        if name.ends_with(OXLINT_SUFFIX) || name == OXLINT_NAME {
            return Some(Self::OxlintJson);
        }

        if ESLINT_JSON_NAMES.contains(&name) {
            return Some(Self::EslintJson);
        }

        if ESLINT_SCRIPT_PREFIXES
            .iter()
            .any(|prefix| name.starts_with(prefix))
        {
            return Some(Self::EslintScript);
        }

        let is_editorconfig =
            EDITORCONFIG_NAMES.contains(&name) || name.ends_with(GLOBALCONFIG_SUFFIX);

        is_editorconfig.then_some(Self::Editorconfig)
    }
}
