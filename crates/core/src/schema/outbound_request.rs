use serde::{Deserialize, Serialize};

use crate::schema::{Evidence, RequestTarget};

/// 一個前端 symbol 送出的請求；path 裡算不出來的段寫成 `*`，從多個候選值展開的標 `speculative`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OutboundRequest {
    pub from: String,
    #[serde(flatten)]
    pub target: RequestTarget,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub speculative: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
}
