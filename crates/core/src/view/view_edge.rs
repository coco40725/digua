use serde::{Deserialize, Serialize};

use crate::view::ViewEdgeKind;

/// 圖上的一條邊；`off_change` 表示改動改到的行沒碰到這條線，往下追改動時不走它；
/// `from_base` 表示 head 已經沒有這條線，是刪掉的方法從 base 的路線找到的。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ViewEdge {
    pub id: String,
    pub from: String,
    pub to: String,
    pub kind: ViewEdgeKind,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub off_change: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub from_base: bool,
}

impl ViewEdge {
    #[must_use]
    pub fn new(from: &str, to: &str, kind: ViewEdgeKind) -> Self {
        Self {
            id: format!("{from}>{to}|{}", kind.as_str()),
            from: from.to_owned(),
            to: to.to_owned(),
            kind,
            off_change: false,
            from_base: false,
        }
    }
    /// head 的程式裡直接寫著的線；只有 base 才有的、實際執行才派送過去的都不算。
    #[must_use]
    pub fn is_static(&self) -> bool {
        !self.from_base && self.kind != ViewEdgeKind::Runs
    }
}
