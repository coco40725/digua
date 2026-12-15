use serde::Serialize;

use crate::schema::{ChannelKeySource, ChannelOperation};

/// 機制裡的一個通道讀寫點，帶著碰到它的 symbol 的名字和位置。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismTouch {
    pub symbol: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    pub op: ChannelOperation,
    pub api: String,
    pub channel: String,
    pub key_source: ChannelKeySource,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub key_function: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
}
