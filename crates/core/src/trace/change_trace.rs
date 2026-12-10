use serde::{Deserialize, Serialize};

use crate::compare::ChangeKind;
use crate::schema::SymbolKind;
use crate::trace::{EntrypointPath, TableImpact};

/// 一個改動往上追到的入口、往下會碰到的表，以及它在影響圖上用到的節點。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChangeTrace {
    pub id: String,
    pub name: String,
    pub kind: Option<SymbolKind>,
    pub change: ChangeKind,
    pub entrypoints: Vec<EntrypointPath>,
    pub tables: Vec<TableImpact>,
    #[serde(skip)]
    pub nodes: Vec<String>,
}
