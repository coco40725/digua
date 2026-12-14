use serde::{Deserialize, Serialize};

/// 相依地圖用到的一條邊界規則：哪個工具、哪份設定檔、規則名稱和說明；線上的 `rules` 用它在清單裡的位置指它。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoundaryRuleSummary {
    pub tool: String,
    pub config: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
}
