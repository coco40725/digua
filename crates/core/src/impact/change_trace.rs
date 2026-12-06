use serde::Serialize;

use crate::compare::ChangeKind;
use crate::impact::EntrypointPath;

/// 一個改動往上追到的所有入口。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ChangeTrace {
    pub id: String,
    pub change: ChangeKind,
    pub entrypoints: Vec<EntrypointPath>,
}
