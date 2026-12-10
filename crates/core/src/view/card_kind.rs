use serde::{Deserialize, Serialize};

/// 卡片是什麼：頁面、類別、介面、前端檔案、資料表、外部服務。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CardKind {
    Page,
    Class,
    Interface,
    File,
    Table,
    External,
}
