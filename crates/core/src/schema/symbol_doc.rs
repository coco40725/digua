use serde::{Deserialize, Serialize};

use crate::schema::{DocParameter, DocReturn};

/// extractor 從註解與宣告整理出的 symbol 說明；沒有內容的欄位不輸出。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SymbolDoc {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signature: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub params: Vec<DocParameter>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub returns: Option<DocReturn>,
}
