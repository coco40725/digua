use serde::{Deserialize, Serialize};

use crate::view::architecture::{ArchitecturePath, RouteEnd, RouteEndKind};

/// 入口底下的一條路線：頁面是它打的一支 API（`ends` 是那支 API 最後碰到的表和外部服務），
/// API 和排程是它碰到的一張表或一個外部服務（`end_kind`）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CatalogRoute {
    pub key: String,
    pub label: String,
    pub writes: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_kind: Option<RouteEndKind>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ends: Vec<RouteEnd>,
    pub paths: Vec<ArchitecturePath>,
}
