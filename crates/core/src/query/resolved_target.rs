/// 一個目標字串對到的東西：是 `card:` 時帶卡片的 key，以及它落在哪些節點。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedTarget {
    pub card: Option<String>,
    pub nodes: Vec<String>,
}
