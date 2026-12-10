use serde::Serialize;

use crate::schema::EntrypointKind;

/// 一個可以當起點的東西：`seed` 是原樣交給 `digua view feature --seed` 的字串，
/// `label`、`detail`（symbol 的檔案、入口的處理函式）給人看，入口另外帶種類。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SeedCandidate {
    pub seed: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub entry_kind: Option<EntrypointKind>,
}
