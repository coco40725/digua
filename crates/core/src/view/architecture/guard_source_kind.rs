use serde::{Deserialize, Serialize};

/// 專案裡實際存在的架構防線來源分類。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GuardSourceKind {
    DependencyBoundary,
    ArchitectureTest,
    FrameworkGuard,
}
