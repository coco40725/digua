use serde::{Deserialize, Serialize};

use crate::view::architecture::{RuleSeverity, SystemRegion};

/// 專案設定裡一條抓未使用 import／using 的規則：哪一區、工具、設定檔、規則名稱、嚴重度、套用路徑。
/// `preset` 是規則從哪個預設組合開的；`enforced_in_build`、`documentation_file` 是 C# 的 build 會不會跑這條規則。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct UnusedImportRule {
    pub region: SystemRegion,
    pub tool: String,
    pub config: String,
    pub rule: String,
    pub severity: RuleSeverity,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preset: Option<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub enforced_in_build: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub documentation_file: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub files: Vec<String>,
}
