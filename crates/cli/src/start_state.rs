use std::sync::{Arc, Mutex};

use crate::analysis_status::AnalysisStatus;
use crate::freshness_status::{FreshnessStatus, lock_freshness};
use crate::opened_report::OpenedReport;
use crate::serve_registration::ServeRegistration;

/// 起始頁模式下伺服器、分析和檢查 origin 的執行緒共用的狀態：目前的分析、開著的報告、它跟 origin 比的結果。
#[derive(Debug)]
pub struct StartState {
    pub analysis: AnalysisStatus,
    pub opened_report: Option<OpenedReport>,
    pub registration: Option<Arc<ServeRegistration>>,
    pub freshness: Arc<Mutex<FreshnessStatus>>,
    pub fetch_gate: Arc<Mutex<()>>,
}

impl StartState {
    pub fn open_report(&mut self, report: OpenedReport) {
        if let Some(registration) = &self.registration
            && let Err(message) = registration.publish(Some(&report.folder))
        {
            eprintln!("digua serve: {message}");
        }

        self.opened_report = Some(report);
        let mut freshness = lock_freshness(&self.freshness);

        *freshness = freshness.restart();
    }
}
