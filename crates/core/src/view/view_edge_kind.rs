use serde::{Deserialize, Serialize};

use crate::trace::GraphEdgeKind;

/// 邊的種類：程式之間的關係、對資料表或 `DbSet` 的讀寫、`DbSet` 對應到資料表、呼叫外部服務；
/// `Runs` 是介面呼叫實際執行的實作，只有 MR 審核的路徑用，靜態相依不算它。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ViewEdgeKind {
    Calls,
    References,
    Implements,
    Overrides,
    Renders,
    Requests,
    Reads,
    Writes,
    Maps,
    External,
    Runs,
}

impl ViewEdgeKind {
    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Calls => "calls",
            Self::References => "references",
            Self::Implements => "implements",
            Self::Overrides => "overrides",
            Self::Renders => "renders",
            Self::Requests => "requests",
            Self::Reads => "reads",
            Self::Writes => "writes",
            Self::Maps => "maps",
            Self::External => "external",
            Self::Runs => "runs",
        }
    }

    #[must_use]
    pub fn is_code(self) -> bool {
        !matches!(
            self,
            Self::Reads | Self::Writes | Self::Maps | Self::External
        )
    }
}

impl From<GraphEdgeKind> for ViewEdgeKind {
    fn from(kind: GraphEdgeKind) -> Self {
        match kind {
            GraphEdgeKind::Calls => Self::Calls,
            GraphEdgeKind::References => Self::References,
            GraphEdgeKind::Implements => Self::Implements,
            GraphEdgeKind::Overrides => Self::Overrides,
            GraphEdgeKind::Renders => Self::Renders,
            GraphEdgeKind::Requests => Self::Requests,
            GraphEdgeKind::Reads => Self::Reads,
            GraphEdgeKind::Writes => Self::Writes,
            GraphEdgeKind::Maps => Self::Maps,
            GraphEdgeKind::Runs => Self::Runs,
        }
    }
}
