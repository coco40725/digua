use serde::{Deserialize, Serialize};

/// 產出快照的 extractor 名稱與版本。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExtractorIdentity {
    pub id: String,
    pub version: String,
}
