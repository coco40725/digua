use serde::Serialize;

use crate::query::{MechanismBreakReason, MechanismTouch};

/// 機制裡靜態讀不準的一個讀寫點。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismBreak {
    pub touch: MechanismTouch,
    pub reason: MechanismBreakReason,
}
