use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemUseKind;

/// 走進路線上一步的那條線是哪一種；第一步是入口本身。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PathHopKind {
    Entry,
    Calls,
    References,
    Implements,
    Overrides,
    Requests,
    Reads,
    Writes,
    Maps,
    Runs,
}

impl From<SystemUseKind> for PathHopKind {
    fn from(kind: SystemUseKind) -> Self {
        match kind {
            SystemUseKind::Calls => Self::Calls,
            SystemUseKind::References => Self::References,
            SystemUseKind::Implements => Self::Implements,
            SystemUseKind::Overrides => Self::Overrides,
            SystemUseKind::Requests => Self::Requests,
            SystemUseKind::Reads => Self::Reads,
            SystemUseKind::Writes => Self::Writes,
            SystemUseKind::Maps => Self::Maps,
            SystemUseKind::Runs => Self::Runs,
        }
    }
}
