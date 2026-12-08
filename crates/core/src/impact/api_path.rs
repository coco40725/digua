use serde::Serialize;

use crate::impact::GraphEdge;

/// 頁面打的一支 API：接到哪個後端入口、哪些前端 symbol 發出請求，前端段的邊（含接到後端入口的那條）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ApiPath {
    pub entry_id: String,
    pub route: String,
    pub request_ids: Vec<String>,
    pub frontend_edges: Vec<GraphEdge>,
}
