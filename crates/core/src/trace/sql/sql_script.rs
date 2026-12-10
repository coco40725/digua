/// 一個 SQL 檔：repo 裡的相對路徑（或 CLI 給的路徑）與內容。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SqlScript {
    pub path: String,
    pub text: String,
}
