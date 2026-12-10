use serde::{Deserialize, Serialize};

/// 地圖專案框裡的一個模組（namespace 或資料夾）和它的類別 key。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MapModule {
    pub name: String,
    pub classes: Vec<String>,
}
