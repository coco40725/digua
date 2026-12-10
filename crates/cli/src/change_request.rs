use serde::{Deserialize, Serialize};

/// 一份報告比的是哪一段變更：兩端的 branch、MR 編號、貼連結時 MR 的 ref、是不是只看架構。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChangeRequest {
    pub base: String,
    pub head: String,
    pub merge_request: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub remote_ref: Option<String>,
    #[serde(default)]
    pub architecture_only: bool,
}
