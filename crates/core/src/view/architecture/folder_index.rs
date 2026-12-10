use std::collections::{BTreeMap, BTreeSet};

/// 相依地圖上每個資料夾直接放了幾張卡、底下有哪些子資料夾；用來把只有一個子資料夾的一串收成一步。
#[derive(Debug, Default)]
pub struct FolderIndex {
    class_counts_by_folder: BTreeMap<String, usize>,
    children_by_folder: BTreeMap<String, BTreeSet<String>>,
}

impl FolderIndex {
    pub fn add_class(&mut self, folder_ids: &[String]) {
        for (parent_id, child_id) in folder_ids.iter().zip(folder_ids.iter().skip(1)) {
            self.children_by_folder
                .entry(parent_id.clone())
                .or_default()
                .insert(child_id.clone());
        }

        if let Some(folder_id) = folder_ids.last() {
            *self
                .class_counts_by_folder
                .entry(folder_id.clone())
                .or_default() += 1;
        }
    }

    #[must_use]
    pub fn is_pass_through(&self, folder_id: &str) -> bool {
        let class_count = self
            .class_counts_by_folder
            .get(folder_id)
            .copied()
            .unwrap_or_default();
        let child_count = self
            .children_by_folder
            .get(folder_id)
            .map_or(0, BTreeSet::len);

        class_count == 0 && child_count == 1
    }
}
