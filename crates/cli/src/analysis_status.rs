use serde_json::{Value, json};

use crate::analysis_progress::AnalysisProgress;
use crate::cancel_signal::CancelSignal;

/// 起始頁目前的分析：還沒開始、正在跑到哪一步、做好了、取消了，或失敗與原因。
#[derive(Debug, Clone)]
pub enum AnalysisStatus {
    Idle,
    Running {
        title: String,
        progress: AnalysisProgress,
        architecture_only: bool,
        cancel_signal: CancelSignal,
    },
    Finished {
        title: String,
        reused: bool,
    },
    Canceled {
        title: String,
    },
    Failed {
        title: String,
        message: String,
    },
}

impl AnalysisStatus {
    pub fn is_running(&self) -> bool {
        matches!(self, Self::Running { .. })
    }

    pub fn is_canceling(&self) -> bool {
        matches!(self, Self::Running { cancel_signal, .. } if cancel_signal.is_canceled())
    }

    pub fn cancel(&self) {
        if let Self::Running { cancel_signal, .. } = self {
            cancel_signal.cancel();
        }
    }

    pub fn to_json(&self) -> Value {
        match self {
            Self::Idle => json!({ "state": "idle" }),
            Self::Running {
                title,
                progress,
                architecture_only,
                cancel_signal,
            } => {
                let mut running = progress.to_json();

                running["state"] = json!("running");
                running["title"] = json!(title);
                running["architecture_only"] = json!(architecture_only);
                running["canceling"] = json!(cancel_signal.is_canceled());

                running
            }
            Self::Finished { title, reused } => {
                json!({ "state": "finished", "title": title, "reused": reused })
            }
            Self::Canceled { title } => json!({ "state": "canceled", "title": title }),
            Self::Failed { title, message } => {
                json!({ "state": "failed", "title": title, "message": message })
            }
        }
    }
}
