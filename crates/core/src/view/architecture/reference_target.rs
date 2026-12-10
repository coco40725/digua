/// 一筆引用指到哪裡：地圖上的一張卡、一張資料表、一個外部服務。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub enum ReferenceTarget {
    Class(String),
    Table(String),
    Service(String),
}
