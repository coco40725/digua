use serde::Serialize;

/// 測到機制裡類別或檔案的一支測試，和它測到其中幾個。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismTest {
    pub path: String,
    pub classes: usize,
}
