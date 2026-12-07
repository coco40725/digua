use serde::{Deserialize, Serialize};

/// 入口的種類；`Page` 是前端的 route。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum EntrypointKind {
    Http,
    Graphql,
    Grpc,
    Job,
    Main,
    Page,
}
