use serde::{Deserialize, Serialize};

use crate::schema::{Evidence, RequestTarget};

/// 一個前端 symbol 送出的請求；path 裡算不出來的段寫成 `*`，從多個候選值展開的標 `speculative`。
/// `via` 是實際送出它的函式（例如包裝 `fetch` 的函式），請求就寫在送出的地方時是 `None`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OutboundRequest {
    pub from: String,
    #[serde(flatten)]
    pub target: RequestTarget,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub speculative: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
}
