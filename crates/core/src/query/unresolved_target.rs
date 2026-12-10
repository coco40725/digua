use serde::{Deserialize, Serialize};

use crate::query::{FocusRole, UnresolvedReason};

/// 焦點裡一個沒對到的目標字串：原本的字串、它的用途、為什麼沒對到。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UnresolvedTarget {
    pub target: String,
    pub role: FocusRole,
    pub reason: UnresolvedReason,
}
