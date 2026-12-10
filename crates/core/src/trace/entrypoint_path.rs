use serde::{Deserialize, Serialize};

use crate::schema::EntrypointKind;

/// 一個受影響的入口，以及從入口走到改動點的最短路徑；頁面依經過的後端入口各有一條。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EntrypointPath {
    pub id: String,
    pub kind: EntrypointKind,
    pub route: String,
    pub path: Vec<String>,
    pub names: Vec<String>,
}
