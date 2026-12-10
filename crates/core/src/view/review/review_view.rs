use serde::{Deserialize, Serialize};

use crate::view::review::{ReviewChange, ReviewUnit};

/// MR 審核畫面的資料：合併過的改動，以及以頁面或 API 為單位的審查單元。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct ReviewView {
    pub changes: Vec<ReviewChange>,
    pub units: Vec<ReviewUnit>,
}
