use serde::{Deserialize, Serialize};

/// 一個起點：agent 給的目標字串，和它對到的節點（類別或檔案的卡片會對到好幾個）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FeatureSeed {
    pub target: String,
    pub nodes: Vec<String>,
}
