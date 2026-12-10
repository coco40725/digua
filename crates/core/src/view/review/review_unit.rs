use serde::{Deserialize, Serialize};

use crate::schema::EntrypointKind;
use crate::trace::TableImpact;
use crate::view::review::{ReviewPath, ReviewUnitKind};

/// 一個審查單元：一個頁面或一支 API，以及走到改動的每條路徑；測試檔裡的路由標成 `is_test`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReviewUnit {
    pub key: String,
    pub kind: ReviewUnitKind,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub entry_kind: Option<EntrypointKind>,
    pub is_test: bool,
    pub change_keys: Vec<String>,
    pub tables: Vec<TableImpact>,
    pub paths: Vec<ReviewPath>,
}
