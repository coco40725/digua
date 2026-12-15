use serde::{Deserialize, Serialize};

use crate::schema::NamespaceRuleMode;

/// ArchUnitNET、NetArchTest 的一條相依規則，換成 repo 裡實際有的 namespace。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NamespaceRule {
    pub mode: NamespaceRuleMode,
    pub from: Vec<String>,
    pub to: Vec<String>,
}
