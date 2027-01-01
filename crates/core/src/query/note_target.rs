use serde::{Deserialize, Serialize};

/// agent 給的目標指到哪裡：symbol id、類別或檔案的卡片、資料表、或頁面與 API 的 route。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoteTarget {
    Symbol(String),
    Card(String),
    Table(String),
    Route(String),
}
