use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemUseKind;

/// 相依地圖上一條彙整過的線：`from` 用到 `to` 幾次、各是哪種關係；在循環裡、違反宣告的分層，
/// 或兩端都在這一層、起點在矩陣順序裡排在終點後面（`upward`）時標出來。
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
}
