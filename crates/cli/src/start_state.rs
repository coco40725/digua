use crate::analysis_status::AnalysisStatus;
use crate::opened_report::OpenedReport;

/// 起始頁模式下伺服器和分析的執行緒共用的狀態：目前的分析，與 viewer 正在看的報告。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StartState {
    pub analysis: AnalysisStatus,
    pub opened_report: Option<OpenedReport>,
}
