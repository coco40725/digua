use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemClass;

/// 專案裡的一個模組：C# 是 namespace，前端是資料夾。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SystemModule {
    pub name: String,
    pub classes: Vec<SystemClass>,
}
