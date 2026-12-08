use serde::{Deserialize, Serialize};

/// viewer 目前在看什麼：模式、頁面或 API、選取的卡片與方法。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ViewContext {
    pub mode: String,
    pub unit: Option<String>,
    pub selected: Vec<String>,
    pub updated_at: String,
}
