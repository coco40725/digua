use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemUseKind;

/// 專案之間的一種連線與次數；`to` 是專案名稱、`database` 或 `external:` 開頭的服務。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SystemLink {
    pub from: String,
    pub to: String,
    pub kind: SystemUseKind,
    pub count: usize,
}
