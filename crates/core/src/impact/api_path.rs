use serde::Serialize;

use crate::impact::GraphEdge;

/// 頁面發的一個請求（一份 GraphQL 文件或一次 HTTP 呼叫）：接到哪些後端入口、前端段的邊（含接到入口的那幾條）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ApiPath {
    pub request_id: String,
    pub route: String,
    pub entry_ids: Vec<String>,
    pub frontend_edges: Vec<GraphEdge>,
}
