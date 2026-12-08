use serde::Serialize;

/// 系統地圖上一條連線的種類。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum SystemUseKind {
    Calls,
    References,
    Requests,
    Reads,
    Writes,
    Maps,
}
