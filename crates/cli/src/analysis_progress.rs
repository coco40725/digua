use serde_json::{Value, json};

use crate::analysis_stage::AnalysisStage;
use crate::extract_step::ExtractStep;

/// 分析跑到哪一步；讀程式的那一步另外帶這次要跑的子步驟和正在跑的那一個。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AnalysisProgress {
    pub stage: AnalysisStage,
    pub steps: Vec<ExtractStep>,
    pub current_step: Option<ExtractStep>,
}

impl AnalysisProgress {
    pub fn new(stage: AnalysisStage, steps: Vec<ExtractStep>, current_step: ExtractStep) -> Self {
        Self {
            stage,
            steps,
            current_step: Some(current_step),
        }
    }

    pub fn to_json(&self) -> Value {
        let step_keys: Vec<&str> = self.steps.iter().map(|step| step.key()).collect();

        json!({
            "stage": self.stage.key(),
            "steps": step_keys,
            "step": self.current_step.map(ExtractStep::key),
        })
    }
}

impl From<AnalysisStage> for AnalysisProgress {
    fn from(stage: AnalysisStage) -> Self {
        Self {
            stage,
            steps: Vec::new(),
            current_step: None,
        }
    }
}
