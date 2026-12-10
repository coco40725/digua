use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemUse;

/// 系統地圖上的一張卡：C# 是一個型別，前端是一個檔案。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SystemClass {
    pub key: String,
    pub name: String,
    pub path: String,
    pub members: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub uses: Vec<SystemUse>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub member_signatures: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub member_summaries: BTreeMap<String, String>,
}
