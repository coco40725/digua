use serde::{Deserialize, Serialize};

/// 專案的分析狀態。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ProjectStatus {
    Analyzed,
    Skipped,
}
