use serde::Serialize;

use crate::view::architecture::DependencyUnit;

/// 相依地圖一層裡的一個單元，連同在自己的分區裡建議排第幾列、在這層的第幾個循環裡、有沒有線連到同一層的其他單元。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LevelUnitAnswer {
    #[serde(flatten)]
    pub unit: DependencyUnit,
    pub rank: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cycle: Option<usize>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub isolated: bool,
}
