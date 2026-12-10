/// 從起點往上、往下走到的節點：子圖的節點、走到的入口、往上走不到入口的起點，
/// 以及收滿上限時停下的節點。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct FeatureSubgraph {
    pub nodes: Vec<String>,
    pub entrypoints: Vec<String>,
    pub unreached: Vec<String>,
    pub cut_at: Vec<String>,
}
