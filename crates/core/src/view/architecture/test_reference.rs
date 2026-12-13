use serde::{Deserialize, Serialize};

/// 涵蓋到某個正式類別的一支測試類別。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct TestReference {
    pub key: String,
    pub name: String,
    pub path: String,
}
