use std::collections::{BTreeMap, BTreeSet};

const SCHEMA_SEPARATOR: char = '.';

/// 同一張表的幾種寫法對到同一個名字：不分大小寫相同的併成一個；
/// 沒有前綴的名字只有一個帶前綴的候選時，併到那個帶前綴的名字。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TableAliases {
    canonical_by_key: BTreeMap<String, String>,
}

impl TableAliases {
    #[must_use]
    pub fn new<'name>(table_names: impl IntoIterator<Item = &'name str>) -> Self {
        let spellings_by_key = group_spellings(table_names);
        let qualified_keys_by_short_name = group_qualified_keys(spellings_by_key.keys());
        let canonical_by_key = spellings_by_key
            .keys()
            .map(|key| {
                let target_key =
                    find_qualified_key(key, &qualified_keys_by_short_name).unwrap_or(key);
                let spelling = spellings_by_key
                    .get(target_key)
                    .and_then(find_common_spelling)
                    .unwrap_or_else(|| key.clone());

                (key.clone(), spelling)
            })
            .collect();

        Self { canonical_by_key }
    }

    /// 這個表名該用的寫法；沒看過的名字原樣交回。
    #[must_use]
    pub fn resolve(&self, table_name: &str) -> String {
        self.canonical_by_key
            .get(&table_name.to_ascii_lowercase())
            .cloned()
            .unwrap_or_else(|| table_name.to_owned())
    }
}

fn group_spellings<'name>(
    table_names: impl IntoIterator<Item = &'name str>,
) -> BTreeMap<String, BTreeMap<String, usize>> {
    let mut spellings_by_key: BTreeMap<String, BTreeMap<String, usize>> = BTreeMap::new();

    for table_name in table_names {
        let counts_by_spelling = spellings_by_key
            .entry(table_name.to_ascii_lowercase())
            .or_default();

        *counts_by_spelling.entry(table_name.to_owned()).or_default() += 1;
    }

    spellings_by_key
}

fn group_qualified_keys<'key>(
    keys: impl Iterator<Item = &'key String>,
) -> BTreeMap<&'key str, BTreeSet<&'key String>> {
    let mut qualified_keys_by_short_name: BTreeMap<&str, BTreeSet<&String>> = BTreeMap::new();

    for key in keys {
        if let Some((_, short_name)) = key.rsplit_once(SCHEMA_SEPARATOR) {
            qualified_keys_by_short_name
                .entry(short_name)
                .or_default()
                .insert(key);
        }
    }

    qualified_keys_by_short_name
}

fn find_qualified_key<'key>(
    key: &str,
    qualified_keys_by_short_name: &BTreeMap<&str, BTreeSet<&'key String>>,
) -> Option<&'key String> {
    if key.contains(SCHEMA_SEPARATOR) {
        return None;
    }

    let candidates = qualified_keys_by_short_name.get(key)?;

    (candidates.len() == 1)
        .then(|| candidates.first().copied())
        .flatten()
}

fn find_common_spelling(counts_by_spelling: &BTreeMap<String, usize>) -> Option<String> {
    counts_by_spelling
        .iter()
        .max_by(
            |(left_spelling, left_count), (right_spelling, right_count)| {
                left_count
                    .cmp(right_count)
                    .then_with(|| right_spelling.cmp(left_spelling))
            },
        )
        .map(|(spelling, _)| spelling.clone())
}
