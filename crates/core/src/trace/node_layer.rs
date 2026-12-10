use serde::{Deserialize, Serialize};

/// 節點在影響圖上的哪一層：由左到右是頁面、前端、請求、後端入口、後端、資料表，外部服務另外一層。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum NodeLayer {
    Page,
    Frontend,
    Request,
    BackendEntry,
    Backend,
    Table,
    External,
}
