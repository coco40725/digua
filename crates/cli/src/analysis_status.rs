use serde_json::{Value, json};

use crate::analysis_stage::AnalysisStage;

/// 起始頁目前的分析：還沒開始、正在跑到哪一步、做好了，或失敗與原因。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AnalysisStatus {
    Idle,
    Running {
        title: String,
        stage: AnalysisStage,
        architecture_only: bool,
    },
    Finished {
        title: String,
        reused: bool,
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

    pub fn to_json(&self) -> Value {
        match self {
            Self::Idle => json!({ "state": "idle" }),
            Self::Running {
                title,
                stage,
                architecture_only,
            } => json!({
                "state": "running",
                "title": title,
                "stage": stage.key(),
                "architecture_only": architecture_only,
            }),
            Self::Finished { title, reused } => {
                json!({ "state": "finished", "title": title, "reused": reused })
            }
            Self::Failed { title, message } => {
                json!({ "state": "failed", "title": title, "message": message })
            }
        }
    }
}
