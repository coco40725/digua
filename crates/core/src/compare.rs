mod change_kind;
mod change_reach;
mod diff_slicer;
mod symbol_change;

pub use change_kind::ChangeKind;
pub use change_reach::compute_change_reach;
pub use diff_slicer::slice_symbol_diffs;
pub use symbol_change::SymbolChange;

use std::collections::BTreeMap;

use crate::schema::Snapshot;

#[must_use]
pub fn compare_snapshots(base: &Snapshot, head: &Snapshot) -> Vec<SymbolChange> {
    let base_hashes = map_body_hashes(base);
    let head_hashes = map_body_hashes(head);
    let mut changes: Vec<SymbolChange> = head_hashes
        .iter()
        .filter_map(|(id, body_hash)| classify_head_symbol(id, body_hash, &base_hashes))
        .collect();
    let removed = base_hashes
        .keys()
        .filter(|id| !head_hashes.contains_key(*id))
        .map(|id| SymbolChange::new(id, ChangeKind::Removed));

    changes.extend(removed);
    changes.sort_by(|left, right| left.id.cmp(&right.id));

    changes
}

fn map_body_hashes(snapshot: &Snapshot) -> BTreeMap<String, String> {
    snapshot
        .symbols
        .iter()
        .map(|symbol| (symbol.id.clone(), symbol.body_hash.clone()))
        .collect()
}

fn classify_head_symbol(
    id: &str,
    body_hash: &str,
    base_hashes: &BTreeMap<String, String>,
) -> Option<SymbolChange> {
    match base_hashes.get(id) {
        None => Some(SymbolChange::new(id, ChangeKind::Added)),
        Some(base_hash) if base_hash != body_hash => Some(SymbolChange::new(id, ChangeKind::Body)),
        Some(_) => None,
    }
}
