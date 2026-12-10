use serde::{Deserialize, Serialize};

/// 相依地圖底部的外部群組：資料表、外部 HTTP、一個外部服務或 SDK、合併起來的其他。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ExternalGroupKind {
    Database,
    Http,
    Service,
    Other,
}
