use serde::{Deserialize, Serialize};

use crate::schema::{ExternalCallKind, SourceLocation};

/// 一個 symbol 呼叫的外部服務；`heuristic` 表示服務名稱或對象是猜的。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExternalCall {
    pub from: String,
    pub service: String,
    pub kind: ExternalCallKind,
    pub target: String,
    pub heuristic: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub location: Option<SourceLocation>,
}
