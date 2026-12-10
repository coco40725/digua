use serde::{Deserialize, Serialize};

/// API 或排程的路線停在哪：寫入的表、只讀的表、外部服務。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum RouteEndKind {
    Write,
    Read,
    Service,
}
