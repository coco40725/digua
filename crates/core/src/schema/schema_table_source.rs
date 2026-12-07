use serde::{Deserialize, Serialize};

/// 資料表結構的來源，優先序由高到低是 schema dump、SQL migration、EF Core model。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SchemaTableSource {
    Dump,
    Migration,
    EfCore,
}
