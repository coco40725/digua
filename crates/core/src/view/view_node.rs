use serde::{Deserialize, Serialize};

use crate::compare::ChangeKind;
use crate::schema::{Entrypoint, SourceLocation, SymbolKind};
use crate::trace::NodeLayer;
use crate::view::NodeSql;

/// 圖上的一個節點：head 的每個 symbol、這次刪掉的 symbol、`DbSet`、資料表、外部服務；
/// `card` 是它畫在哪張卡，`member` 是它在卡上那一列的名字。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ViewNode {
    pub id: String,
    pub name: String,
    pub member: String,
    pub card: String,
    pub layer: NodeLayer,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<SymbolKind>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub location: Option<SourceLocation>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub entrypoint: Option<Entrypoint>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub change: Option<ChangeKind>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sql: Vec<NodeSql>,
}
