use serde::{Deserialize, Serialize};

use crate::view::architecture::GuardSourceKind;

/// 專案裡偵測到的一條實際防線設定檔或架構測試檔，附解析出的規則與納管模組。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct GuardSource {
    pub kind: GuardSourceKind,
    pub tool: String,
    pub path: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub rules: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub governed_units: Vec<String>,
}
