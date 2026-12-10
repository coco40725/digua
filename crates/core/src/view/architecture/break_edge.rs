use serde::{Deserialize, Serialize};

use crate::view::architecture::ReferenceSite;

/// 解開循環要拿掉的一條線：`count` 是這條線的引用數；`sites` 是其中找得到位置的引用，
/// 依檔名和行號排，最多列 `BreakEdge::SITE_LIMIT` 筆。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BreakEdge {
    pub from: String,
    pub to: String,
    pub count: usize,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sites: Vec<ReferenceSite>,
}

impl BreakEdge {
    pub const SITE_LIMIT: usize = 10;
}
