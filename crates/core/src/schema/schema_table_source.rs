use serde::{Deserialize, Serialize};

/// 資料表結構的來源，優先序由高到低是 schema dump、SQL migration、EF Core model、類別上的 `[Table]`；
/// `SqlOnly` 是只在程式送出的 SQL 裡看到、沒有結構的表。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SchemaTableSource {
    Dump,
    Migration,
    EfCore,
    EntityAttribute,
    SqlOnly,
}
