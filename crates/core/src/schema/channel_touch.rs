use serde::{Deserialize, Serialize};

use crate::schema::{ChannelKeySource, ChannelKind, ChannelOperation, Evidence};

/// 一個 symbol 碰到瀏覽器通道的地方：用哪個 API 對哪個通道做什麼；`via` 是經過的包裝函式，
/// 監聽的話 `handlers` 是事件觸發後呼叫的函式。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChannelTouch {
    pub from: String,
    pub kind: ChannelKind,
    pub op: ChannelOperation,
    pub api: String,
    pub channel: String,
    pub key_source: ChannelKeySource,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key_function: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub handlers: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub evidence: Option<Evidence>,
}
