use serde::{Deserialize, Serialize};

use crate::schema::{EntrypointKind, Evidence};

/// 外部會觸發的入口與它的路由或名稱；`registration` 是背景服務在哪一行註冊給 host 啟動。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entrypoint {
    pub kind: EntrypointKind,
    pub route: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub registration: Option<Evidence>,
}
