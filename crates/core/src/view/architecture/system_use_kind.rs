use serde::{Deserialize, Serialize};

use crate::view::ViewEdgeKind;

/// 系統地圖上一條連線的種類；實作與覆寫是執行時才派送過去，不是程式碼依賴；
/// `Runs` 是介面呼叫實際執行的實作。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SystemUseKind {
    Calls,
    References,
    Implements,
    Overrides,
    Requests,
    Reads,
    Writes,
    Maps,
    Runs,
}

impl From<ViewEdgeKind> for SystemUseKind {
    fn from(kind: ViewEdgeKind) -> Self {
        match kind {
            ViewEdgeKind::Calls | ViewEdgeKind::Renders | ViewEdgeKind::External => Self::Calls,
            ViewEdgeKind::References => Self::References,
            ViewEdgeKind::Implements => Self::Implements,
            ViewEdgeKind::Overrides => Self::Overrides,
            ViewEdgeKind::Requests => Self::Requests,
            ViewEdgeKind::Reads => Self::Reads,
            ViewEdgeKind::Writes => Self::Writes,
            ViewEdgeKind::Maps => Self::Maps,
            ViewEdgeKind::Runs => Self::Runs,
        }
    }
}
