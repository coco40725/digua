use serde::{Deserialize, Serialize};

/// 卡片畫在哪一區：前端、後端、資料庫、外部服務。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ViewRegion {
    Frontend,
    Backend,
    Database,
    External,
}
