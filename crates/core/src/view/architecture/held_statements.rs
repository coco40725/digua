use std::collections::{BTreeMap, BTreeSet};

/// 共用類別裡，SQL 由別的類別建物件時傳進來的那些表：哪個成員碰的哪張表，只有經過哪些類別才算。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HeldStatements {
    holders_by_use: BTreeMap<(String, String), BTreeSet<String>>,
    holders_by_shared_class: BTreeMap<String, BTreeSet<String>>,
}

impl HeldStatements {
    pub fn insert(&mut self, class: &str, member_use: (String, String), holders: BTreeSet<String>) {
        self.holders_by_shared_class
            .entry(class.to_owned())
            .or_default()
            .extend(holders.iter().cloned());
        self.holders_by_use.insert(member_use, holders);
    }

    /// 走進共用類別時，路上最後經過的是哪一個傳 SQL 進去的類別；不是共用類別就沒有。
    pub fn find_holder<'trail>(
        &self,
        class: &str,
        trail_classes: impl DoubleEndedIterator<Item = &'trail str>,
    ) -> Option<&'trail str> {
        let holders = self.holders_by_shared_class.get(class)?;

        trail_classes
            .rev()
            .find(|candidate| holders.contains(*candidate))
    }

    #[must_use]
    pub fn is_reachable(&self, member_use: &(String, String), holder: Option<&str>) -> bool {
        self.holders_by_use
            .get(member_use)
            .is_none_or(|holders| holder.is_some_and(|class| holders.contains(class)))
    }
}
