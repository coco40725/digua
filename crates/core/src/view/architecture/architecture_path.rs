use serde::{Deserialize, Serialize};

use crate::view::architecture::PathHop;

/// 系統架構上的一條路線：從入口一步一步走到終點。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArchitecturePath {
    pub key: String,
    pub hops: Vec<PathHop>,
}
