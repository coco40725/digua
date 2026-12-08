use serde::{Deserialize, Serialize};

/// GraphQL schema 裡一個物件型別的欄位，與它回傳的型別名（拆掉清單、non-null）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct GraphqlField {
    pub owner: String,
    pub name: String,
    pub returns: String,
}
