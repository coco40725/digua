/// agent 給的目標指到哪裡：symbol id、類別或檔案的卡片、資料表、或頁面與 API 的 route。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FocusTarget {
    Symbol(String),
    Card(String),
    Table(String),
    Route(String),
}
