use serde::{Deserialize, Serialize};

/// 相依地圖上一個單元是什麼：C# 專案、前端套件、namespace、資料夾，或最底層的類別（前端是檔案）。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum DependencyUnitKind {
    Project,
    Package,
    Namespace,
    Folder,
    Class,
}
