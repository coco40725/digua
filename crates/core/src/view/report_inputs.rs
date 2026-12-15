use std::collections::{BTreeMap, BTreeSet};

use crate::schema::SchemaTable;
use crate::view::architecture::{ComplexityRule, GuardSource, SystemClass};

/// 組 viewer 補充資料時，快照以外要從 cli 拿的東西：合併好的資料表、整個 repo 的 diff、原始碼連結樣板、
/// 影響路徑經過的 symbol、被分析的 repo 的防線來源和複雜度規則、從完整快照算出的測試類別與類別之間的 render。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct ReportInputs {
    pub schema_tables: Vec<SchemaTable>,
    pub repository_diff: String,
    pub source_url: Option<String>,
    pub traced_symbols: BTreeSet<String>,
    pub guard_sources: Vec<GuardSource>,
    pub complexity_rules: Vec<ComplexityRule>,
    pub test_classes: Vec<SystemClass>,
    pub rendered_classes: BTreeMap<String, BTreeSet<String>>,
}
