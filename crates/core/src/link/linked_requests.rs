use crate::schema::{Edge, OutboundRequest};

/// 前端請求接到後端入口的結果：新的 `requests` 邊、接上的請求，以及對不上的請求目標。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct LinkedRequests {
    pub edges: Vec<Edge>,
    pub target_count: usize,
    pub unmatched_targets: Vec<String>,
    pub matched_requests: Vec<OutboundRequest>,
}
