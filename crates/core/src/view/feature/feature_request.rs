use crate::view::feature::FeatureSeed;

/// 要算的功能子圖：名字、產生時間（cli 給）和已經對到節點的起點。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeatureRequest {
    pub name: String,
    pub created_at: String,
    pub seeds: Vec<FeatureSeed>,
}
