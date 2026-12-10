use serde::{Deserialize, Serialize};

use crate::query::{FocusPick, FocusRequest, UnresolvedTarget};

/// agent 要畫面聚焦的東西，存成報告資料夾的 `focus.json`：只放 `ViewData` 卡片的 key 和節點 id，
/// 不放邊；另外帶原本的目標字串，和沒對到、被上限截掉的地方。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Focus {
    pub version: u32,
    pub name: String,
    pub created_at: String,
    pub head: String,
    pub request: FocusRequest,
    pub cards: Vec<String>,
    pub members: Vec<String>,
    pub selected: Vec<FocusPick>,
    pub unresolved: Vec<UnresolvedTarget>,
    pub unreached: Vec<String>,
    pub truncated: bool,
    pub node_limit: usize,
    pub cut_at: Vec<String>,
}

/// 目前的 `focus.json` 格式版本。
pub const FOCUS_VERSION: u32 = 1;
