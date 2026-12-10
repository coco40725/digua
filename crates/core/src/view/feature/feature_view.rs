use serde::{Deserialize, Serialize};

use crate::view::feature::{FeatureMember, FeaturePath, FeatureSeed};

/// 功能子圖：名字、產生時間、起點、每個節點的方向和距離、走到的入口與資料表或外部服務、
/// 入口到起點和起點到終點的路徑。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FeatureView {
    pub name: String,
    pub created_at: String,
    pub seeds: Vec<FeatureSeed>,
    pub members: Vec<FeatureMember>,
    pub entrypoints: Vec<String>,
    pub resources: Vec<String>,
    pub paths: Vec<FeaturePath>,
}
