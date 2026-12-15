use serde::Serialize;

use crate::query::MechanismStore;

/// 機制樹上的一個 symbol：它直接碰到的儲存、送出的 API 請求，和下一層的 symbol。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismStep {
    pub symbol: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub stores: Vec<MechanismStore>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub requests: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub next: Vec<MechanismStep>,
}
