use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemUseKind;

/// 相依地圖上一條彙整過的線：`from` 用到 `to` 幾次、各是哪種關係，在循環裡、違反邊界規則或排序往上（`upward`）時標出來；
/// `rules` 是每一對檔案都被檢查時的規則，`violated_rules` 是被違反的規則。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DependencyEdge {
    pub from: String,
    pub to: String,
    pub count: usize,
    pub kinds: BTreeMap<SystemUseKind, usize>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub in_cycle: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub violation: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub upward: bool,
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    pub rules: BTreeSet<usize>,
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    pub violated_rules: BTreeSet<usize>,
}
