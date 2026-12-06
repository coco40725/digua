use serde::Serialize;

use crate::compare::ChangeKind;
use crate::impact::{EntrypointPath, TableImpact};
use crate::schema::SymbolKind;

/// 一個改動往上追到的入口，與往下會碰到的表。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ChangeTrace {
    pub id: String,
    pub name: String,
    pub kind: Option<SymbolKind>,
    pub change: ChangeKind,
    pub entrypoints: Vec<EntrypointPath>,
    pub tables: Vec<TableImpact>,
}
