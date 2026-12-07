use serde::{Deserialize, Serialize};

/// 資料表的一個索引；主鍵也列成一個唯一索引。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SchemaIndex {
    pub name: String,
    pub columns: Vec<String>,
    pub unique: bool,
}
