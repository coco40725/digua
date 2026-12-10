use serde::{Deserialize, Serialize};

use crate::view::{CardKind, ViewRegion};

/// 一張卡：C# 是一個型別，前端是一個檔案，頁面、資料表、外部服務各自一張；節點的 `card` 指到這裡的 `key`。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ViewCard {
    pub key: String,
    pub kind: CardKind,
    pub title: String,
    pub region: ViewRegion,
}
