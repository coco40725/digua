use serde::{Deserialize, Serialize};

use crate::schema::{Evidence, UnresolvedReason};

/// 追不下去的地方：從哪個 symbol、為什麼。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UnresolvedReference {
    pub from: String,
    pub reason: UnresolvedReason,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
}
