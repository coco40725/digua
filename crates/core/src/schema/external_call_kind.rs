use serde::{Deserialize, Serialize};

/// 外部呼叫的種類。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ExternalCallKind {
    Http,
    Grpc,
    Storage,
    Cache,
    Queue,
    Search,
}
