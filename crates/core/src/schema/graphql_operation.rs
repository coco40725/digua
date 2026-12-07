use serde::{Deserialize, Serialize};

/// GraphQL 文件的種類。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum GraphqlOperation {
    Query,
    Mutation,
    Subscription,
}
