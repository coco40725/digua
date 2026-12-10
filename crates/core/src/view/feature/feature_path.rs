use serde::{Deserialize, Serialize};

use crate::view::feature::FeatureDirection;

/// 一條最短路徑，節點由上往下排：`up` 是入口走到起點，`down` 是起點走到資料表或外部服務；
/// `edges` 是沿途的邊 id。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FeaturePath {
    pub direction: FeatureDirection,
    pub seed: String,
    pub end: String,
    pub nodes: Vec<String>,
    pub edges: Vec<String>,
}
