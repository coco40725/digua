use serde::{Deserialize, Serialize};

use crate::schema::EntrypointKind;

/// 外部會觸發的入口與它的路由或名稱。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entrypoint {
    pub kind: EntrypointKind,
    pub route: String,
}
