use serde::{Deserialize, Serialize};

/// 地圖上的一層資料夾：直接放在這層的類別 key、底下的資料夾、總共幾個檔案（類別）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FolderNode {
    pub key: String,
    pub label: String,
    pub path: String,
    pub classes: Vec<String>,
    pub folders: Vec<FolderNode>,
    pub file_count: usize,
}
