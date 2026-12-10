use serde::{Deserialize, Serialize};

/// 一個類別的父類別（有方法被它覆寫）和介面（有方法被它實作），都是系統地圖的類別 key。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct ClassLineage {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub extends: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub implements: Vec<String>,
}
