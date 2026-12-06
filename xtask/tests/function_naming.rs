fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_naming(text: &str) -> bool {
    collect_rule_names("crates/core/src/lib.rs", text).contains(&"function_naming".to_owned())
}

#[test]
fn function_not_starting_with_verb_is_rejected() {
    assert!(lint_naming("fn total_price() -> u8 {\n    1\n}\n"));
}

#[test]
fn function_with_preposition_is_rejected() {
    assert!(lint_naming(
        "fn find_callers_of_symbol() -> u8 {\n    1\n}\n"
    ));
}

#[test]
fn function_with_by_is_accepted() {
    assert!(!lint_naming(
        "fn group_symbols_by_file() -> u8 {\n    1\n}\n"
    ));
}

#[test]
fn conversion_prefix_as_is_accepted() {
    assert!(!lint_naming("fn as_text() -> u8 {\n    1\n}\n"));
}

#[test]
fn getter_with_only_self_is_accepted() {
    assert!(!lint_naming(
        "struct Symbol;\n\nimpl Symbol {\n    fn name(&self) -> u8 {\n        1\n    }\n}\n"
    ));
}

#[test]
fn trait_implementation_is_skipped() {
    assert!(!lint_naming(
        "struct Symbol;\n\nimpl Default for Symbol {\n    fn default() -> Self {\n        Self\n    }\n}\n"
    ));
}

#[test]
fn test_function_is_skipped() {
    assert!(!lint_naming("#[test]\nfn totals_are_summed() {}\n"));
}

#[test]
fn vague_type_name_is_rejected() {
    assert!(lint_naming("struct SnapshotManager;\n"));
}

#[test]
fn specific_type_name_is_accepted() {
    assert!(!lint_naming("struct SnapshotComparison;\n"));
}
