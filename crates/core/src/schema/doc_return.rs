use serde::{Deserialize, Serialize};

/// symbol 說明裡的回傳值。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DocReturn {
    #[serde(rename = "type")]
    pub type_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}
