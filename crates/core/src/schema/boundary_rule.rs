use serde::{Deserialize, Serialize};

use crate::schema::{BoundaryCheck, NamespaceRule};

/// 一條邊界規則：名稱、說明；dependency-cruiser 的帶它檢查到的 import，ArchUnitNET、NetArchTest 的帶 namespace。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoundaryRule {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(default)]
    pub checks: Vec<BoundaryCheck>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub namespaces: Option<NamespaceRule>,
}
