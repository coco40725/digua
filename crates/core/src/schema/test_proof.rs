use serde::{Deserialize, Serialize};

/// 判斷測試種類的依據：從測試一路經過 `steps`，最後碰到 `target`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TestProof {
    pub steps: Vec<String>,
    pub target: String,
}
