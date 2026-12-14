use std::collections::BTreeSet;

/// 一條線被哪些邊界規則檢查：`rules` 只在線底下每一對檔案都有規則檢查時才有，`violated_rules` 是有一對違反的規則。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct BoundaryVerdict {
    pub rules: BTreeSet<usize>,
    pub violated_rules: BTreeSet<usize>,
}
