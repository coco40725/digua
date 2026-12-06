fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_file_shape(relative_path: &str, text: &str) -> bool {
    collect_rule_names(relative_path, text).contains(&"file_shape".to_owned())
}

#[test]
fn two_public_types_in_one_file_are_rejected() {
    assert!(lint_file_shape(
        "crates/core/src/symbol.rs",
        "pub struct Symbol;\n\npub struct Edge;\n"
    ));
}

#[test]
fn private_helper_type_is_accepted() {
    assert!(!lint_file_shape(
        "crates/core/src/symbol.rs",
        "pub struct Symbol;\n\nstruct SymbolDraft;\n"
    ));
}

#[test]
fn file_name_not_matching_type_is_rejected() {
    assert!(lint_file_shape(
        "crates/core/src/edge.rs",
        "pub struct Symbol;\n"
    ));
}

#[test]
fn module_root_is_exempt_from_file_name() {
    assert!(!lint_file_shape(
        "crates/core/src/lib.rs",
        "pub struct Symbol;\n"
    ));
}

#[test]
fn file_over_400_lines_is_rejected() {
    let body = "pub fn compute_total() -> u8 {\n    1\n}\n".repeat(134);

    assert!(lint_file_shape("crates/core/src/compute.rs", &body));
}

#[test]
fn test_file_over_400_lines_is_accepted() {
    let body = "fn totals_are_summed() -> u8 {\n    1\n}\n".repeat(134);

    assert!(!lint_file_shape("crates/core/tests/compute.rs", &body));
}
