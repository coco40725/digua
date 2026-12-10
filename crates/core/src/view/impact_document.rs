use serde::Serialize;

use crate::trace::ImpactReport;
use crate::view::ReportExtensions;

/// 寫進 `impact.json` 的內容：影響報告加上 viewer 的補充資料，欄位攤平在同一層。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ImpactDocument {
    #[serde(flatten)]
    pub report: ImpactReport,
    #[serde(flatten)]
    pub extensions: ReportExtensions,
}
