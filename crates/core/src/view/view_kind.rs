use serde::{Deserialize, Serialize};

/// 這份 `ViewData` 是哪一種畫面：`analyze` 寫的 MR 審核與系統架構，或從起點算出的功能子圖。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum ViewKind {
    #[default]
    Review,
    Feature,
}
