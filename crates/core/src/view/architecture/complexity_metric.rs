use serde::{Deserialize, Serialize};

/// 一條複雜度規則量的是什麼：圈複雜度、認知複雜度、巢狀深度、陳述式數、函式行數、檔案行數、參數數量。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ComplexityMetric {
    Cyclomatic,
    Cognitive,
    Depth,
    Statements,
    FunctionLines,
    FileLines,
    Params,
}
