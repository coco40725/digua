use std::collections::BTreeMap;

use crate::schema::{Edge, OutboundRequest};

/// 前端請求接到後端入口的結果：新的 `requests` 邊、接上的請求、對不上的請求目標，
/// 以及經過別的函式送出的 `requests` 邊（key 是邊的兩端）由哪個函式送出。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct LinkedRequests {
    pub edges: Vec<Edge>,
    pub target_count: usize,
    pub unmatched_targets: Vec<String>,
    pub matched_requests: Vec<OutboundRequest>,
    pub senders_by_edge: BTreeMap<(String, String), String>,
}
