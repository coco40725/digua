use serde::{Deserialize, Serialize};

/// 對通道做的事：讀、寫、刪、掃整個、監聽、檢查、送出、開啟、排程、註冊。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ChannelOperation {
    Read,
    Write,
    Remove,
    Scan,
    Listen,
    Check,
    Emit,
    Open,
    Schedule,
    Register,
}
