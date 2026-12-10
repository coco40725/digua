use serde::{Deserialize, Serialize};

use crate::view::architecture::SystemUseKind;

/// 一筆引用寫在哪個檔案的哪一行（從 1 起算）、是哪一種關係；`from`、`to` 是兩端的 symbol id，
/// 方向跟相依地圖的線一樣，實作與覆寫由實作的一方指向被實作的一方。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct ReferenceSite {
    pub path: String,
    pub line: u32,
    pub kind: SystemUseKind,
    pub from: String,
    pub to: String,
}
