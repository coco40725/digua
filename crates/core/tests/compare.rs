mod support;

use digua_core::compare::{ChangeKind, SymbolChange, compare_snapshots};
use support::{build_snapshot, build_symbol};

fn compare_symbols(
    base_symbols: &[(&str, &str)],
    head_symbols: &[(&str, &str)],
) -> Vec<SymbolChange> {
    let base = build_snapshot(
        base_symbols
            .iter()
            .map(|(id, hash)| build_symbol(id, hash))
            .collect(),
        Vec::new(),
    );
    let head = build_snapshot(
        head_symbols
            .iter()
            .map(|(id, hash)| build_symbol(id, hash))
            .collect(),
        Vec::new(),
    );

    compare_snapshots(&base, &head)
}

#[test]
fn different_body_hash_is_a_body_change() {
    let changes = compare_symbols(&[("save", "old")], &[("save", "new")]);

    assert_eq!(changes, vec![SymbolChange::new("save", ChangeKind::Body)]);
}

#[test]
fn same_body_hash_is_not_a_change() {
    let changes = compare_symbols(&[("save", "same")], &[("save", "same")]);

    assert_eq!(changes, Vec::<SymbolChange>::new());
}

#[test]
fn symbol_only_in_head_is_added_and_only_in_base_is_removed() {
    let changes = compare_symbols(&[("old_method", "hash")], &[("new_method", "hash")]);

    assert_eq!(
        changes,
        vec![
            SymbolChange::new("new_method", ChangeKind::Added),
            SymbolChange::new("old_method", ChangeKind::Removed),
        ]
    );
}
