use serde::{Deserialize, Serialize};

/// symbol 在原始檔裡的位置，行號從 1 起算。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SourceLocation {
    pub path: String,
    pub start_line: u32,
    pub end_line: u32,
}
