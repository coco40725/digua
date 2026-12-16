use serde::{Deserialize, Serialize};

use crate::schema::ProjectEntry;
use crate::view::architecture::{ComplexityRule, GuardSource, UnusedImportRule};

/// 分析涵蓋到哪裡：分析了哪些專案、追不到的呼叫數、前端請求接上幾個、追不到入口的改動；
/// 有專案既有防線來源、lint 設定裡的複雜度規則、抓未使用 import 的規則時一併帶出。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct Coverage {
    pub projects: Vec<ProjectEntry>,
    pub unresolved_count: usize,
    pub request_target_count: usize,
    pub unmatched_request_targets: Vec<String>,
    pub unreached: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub guard_sources: Vec<GuardSource>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub complexity_rules: Vec<ComplexityRule>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub unused_import_rules: Vec<UnusedImportRule>,
}
