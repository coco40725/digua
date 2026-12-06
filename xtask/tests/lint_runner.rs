use xtask::lint_text;

#[test]
fn clean_source_has_no_violations() {
    let violations = lint_text(
        "crates/core/src/lib.rs",
        "pub fn compute_total() -> u8 {\n    1\n}\n",
    );

    assert!(violations.is_empty(), "{violations:?}");
}
