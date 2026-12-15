/// 一張 C# 類別卡屬於哪個專案（組件名稱）、哪個 namespace。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClassOrigin {
    pub assembly: String,
    pub namespace: String,
}
