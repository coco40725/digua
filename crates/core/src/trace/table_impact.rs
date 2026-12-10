use serde::{Deserialize, Serialize};

use crate::trace::sql::SqlOperation;

/// 一張會被碰到的表，以及對它做的事。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TableImpact {
    pub table: String,
    pub operations: Vec<SqlOperation>,
    pub heuristic: bool,
}
