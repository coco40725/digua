use serde::{Deserialize, Serialize};

/// 功能子圖被上限截掉的地方：每個方向最多收幾個節點、在哪些節點停下、
/// 最多列幾條路徑、超過上限沒列出的路徑數。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FeatureCoverage {
    pub node_limit: usize,
    pub cut_at: Vec<String>,
    pub path_limit: usize,
    pub omitted_paths: usize,
}
