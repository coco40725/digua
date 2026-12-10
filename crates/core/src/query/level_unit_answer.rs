use serde::Serialize;

use crate::view::architecture::DependencyUnit;

/// 相依地圖一層裡的一個單元，連同建議排在第幾列、在這層的第幾個循環裡。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LevelUnitAnswer {
    #[serde(flatten)]
    pub unit: DependencyUnit,
    pub rank: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cycle: Option<usize>,
}
