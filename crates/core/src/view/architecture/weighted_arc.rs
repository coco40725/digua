/// 循環裡的一條線：兩端是成員在循環裡的位置，`weight` 是這條線的引用數。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WeightedArc {
    pub from: usize,
    pub to: usize,
    pub weight: usize,
}
