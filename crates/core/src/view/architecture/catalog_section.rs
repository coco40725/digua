use serde::{Deserialize, Serialize};

/// 入口清單的三塊：頁面、API、排程。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CatalogSection {
    Page,
    Api,
    Job,
}
