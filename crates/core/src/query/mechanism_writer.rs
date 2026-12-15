use serde::Serialize;

use crate::query::{MechanismStep, MechanismTouch};

/// 一個寫進儲存的地方，和往上找到的呼叫者樹（`callers.next` 是呼叫它的 symbol）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismWriter {
    pub touch: MechanismTouch,
    pub callers: MechanismStep,
}
