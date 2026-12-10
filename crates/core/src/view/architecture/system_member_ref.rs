use serde::{Deserialize, Serialize};

/// 系統地圖上的一個方法：卡（類別或檔案）的 key 與方法名。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SystemMemberRef {
    pub class: String,
    pub member: String,
}
