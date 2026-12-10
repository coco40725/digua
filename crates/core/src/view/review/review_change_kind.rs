use serde::{Deserialize, Serialize};

use crate::compare::ChangeKind;

/// 畫面上的改動種類：新增、刪除、內容改了，或同名方法一刪一增的簽章改動。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ReviewChangeKind {
    Added,
    Removed,
    Body,
    Signature,
}

impl From<ChangeKind> for ReviewChangeKind {
    fn from(kind: ChangeKind) -> Self {
        match kind {
            ChangeKind::Added => Self::Added,
            ChangeKind::Removed => Self::Removed,
            ChangeKind::Body => Self::Body,
        }
    }
}
