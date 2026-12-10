use serde::{Deserialize, Serialize};

/// viewer 目前在看什麼：模式、頁面或 API、選取的卡片與方法、正在顯示的 agent 聚焦。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ViewContext {
    pub mode: String,
    pub unit: Option<String>,
    pub selected: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub focus: Option<String>,
    pub updated_at: String,
}
