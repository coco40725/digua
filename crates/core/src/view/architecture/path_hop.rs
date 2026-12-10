use serde::{Deserialize, Serialize};

use crate::view::architecture::PathHopKind;

/// 路線上的一步：`target` 是 `class:`、`table:` 或 `external:` 開頭，類別帶方法名；`kind` 是走進這一步的那條線。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PathHop {
    pub target: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub member: Option<String>,
    pub name: String,
    pub kind: PathHopKind,
}
