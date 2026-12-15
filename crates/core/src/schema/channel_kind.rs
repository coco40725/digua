use serde::{Deserialize, Serialize};

/// 通道的種類：儲存、連線狀態、頁面生命週期、自訂事件、計時器、背景（service worker）。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ChannelKind {
    Storage,
    Connectivity,
    Lifecycle,
    Event,
    Timer,
    Background,
}
