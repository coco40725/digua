use serde::{Deserialize, Serialize};

use crate::schema::GraphqlOperation;

/// 前端請求打到後端的哪裡：GraphQL 的根欄位與巢狀欄位路徑，或 HTTP 的 method 與 path。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "protocol", rename_all = "kebab-case")]
pub enum RequestTarget {
    Graphql {
        operation: GraphqlOperation,
        root_fields: Vec<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        nested_fields: Vec<String>,
    },
    Http {
        method: String,
        path: String,
    },
}
