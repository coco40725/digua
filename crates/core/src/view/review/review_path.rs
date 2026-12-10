use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::trace::TouchedPathKind;
use crate::view::review::CollapseCard;

/// 單元底下的一條路徑：經過的節點、畫出來的邊（`edges` 是 `ViewData.edges` 的 id），
/// 每張卡的層數、同區上下層（`collapse_cards`，上層排在下層前），以及「只看改動」時要畫的卡。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReviewPath {
    pub key: String,
    pub kind: TouchedPathKind,
    pub label: String,
    pub change_keys: Vec<String>,
    pub symbol_ids: Vec<String>,
    pub names: Vec<String>,
    pub edges: Vec<String>,
    pub card_depths: BTreeMap<String, usize>,
    pub anchor_cards: Vec<String>,
    pub collapse_cards: Vec<CollapseCard>,
}
