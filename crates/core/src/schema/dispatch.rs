use serde::{Deserialize, Serialize};

use crate::schema::Evidence;

/// 呼叫介面或虛擬成員時實際執行的成員：`from` 呼叫 `via`，跑的是 `to`；
/// `registration` 是決定它的 DI 註冊。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Dispatch {
    pub from: String,
    pub via: String,
    pub to: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub registration: Option<Evidence>,
}
