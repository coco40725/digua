use serde::{Deserialize, Serialize};

use crate::schema::{SourceLocation, TestLevel, TestProof, TestTag};

/// 專案裡寫的一個測試；`groups` 是外層分組，`skipped` 有值代表被跳過，內容是原因。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TestCase {
    pub id: String,
    pub groups: Vec<String>,
    pub name: String,
    pub tags: Vec<TestTag>,
    pub level: TestLevel,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proof: Option<TestProof>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub skipped: Option<String>,
    pub location: SourceLocation,
}
