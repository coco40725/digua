use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::schema::{ChannelTouch, Dispatch, ExternalCall, SchemaTable, SymbolDoc, TestCase};
use crate::trace::{ChangeTrace, TableImpact};
use crate::view::architecture::ArchitectureView;
use crate::view::review::ReviewView;
use crate::view::{ColumnAccess, Coverage, ViewCard, ViewEdge, ViewNode};

/// analyzer 交給畫面、`summary.md` 和 agent 查詢的唯一一份資料：節點、邊、卡片、改動、審查單元、系統架構與補充說明；
/// 畫面上的每個節點和每條線都在這裡。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ViewData {
    pub version: u32,
    pub base: String,
    pub head: String,
    pub coverage: Coverage,
    pub nodes: Vec<ViewNode>,
    pub edges: Vec<ViewEdge>,
    pub cards: Vec<ViewCard>,
    pub changes: Vec<ChangeTrace>,
    pub tables: Vec<TableImpact>,
    pub review: ReviewView,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub architecture: Option<ArchitectureView>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub docs: BTreeMap<String, SymbolDoc>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub schema: Vec<SchemaTable>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub database_kinds: Vec<String>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub table_databases: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub column_access: Vec<ColumnAccess>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub external_calls: Vec<ExternalCall>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub diffs: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_url: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub dispatches: Vec<Dispatch>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub channel_touches: Vec<ChannelTouch>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub test_cases: Vec<TestCase>,
}

/// 目前的 `ViewData` 格式版本；讀到不同版本的報告要重新分析。
pub const VIEW_DATA_VERSION: u32 = 1;
