use serde::Serialize;

use crate::query::MechanismStep;

/// 從 symbol 起點出發的兩棵樹：往上是誰會觸發它，往下是它一路碰到的儲存和 API。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismStart {
    pub callers: MechanismStep,
    pub callees: MechanismStep,
}
