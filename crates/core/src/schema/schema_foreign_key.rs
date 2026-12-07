use serde::{Deserialize, Serialize};

/// 一個外鍵：本表的 `columns` 參照 `table` 的 `references`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SchemaForeignKey {
    pub columns: Vec<String>,
    pub table: String,
    pub references: Vec<String>,
}
