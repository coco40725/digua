fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

#[test]
fn line_comment_is_rejected() {
    let rule_names = collect_rule_names(
        "crates/core/src/lib.rs",
        "// 說明\npub fn compute_total() -> u8 {\n    1\n}\n",
    );

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn block_comment_is_rejected() {
    let rule_names = collect_rule_names(
        "crates/core/src/lib.rs",
        "/* 說明 */\npub fn compute_total() -> u8 {\n    1\n}\n",
    );

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn doc_comment_with_three_lines_is_rejected() {
    let text = "/// 第一行\n/// 第二行\n/// 第三行\npub fn compute_total() -> u8 {\n    1\n}\n";
    let rule_names = collect_rule_names("crates/core/src/lib.rs", text);

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn doc_comment_over_160_chars_is_rejected() {
    let long_line = "字".repeat(161);
    let text = format!("/// {long_line}\npub fn compute_total() -> u8 {{\n    1\n}}\n");
    let rule_names = collect_rule_names("crates/core/src/lib.rs", &text);

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn two_line_doc_comment_is_accepted() {
    let text = "/// 第一行\n/// 第二行\npub fn compute_total() -> u8 {\n    1\n}\n";
    let rule_names = collect_rule_names("crates/core/src/lib.rs", text);

    assert!(!rule_names.contains(&"comments".to_owned()));
}

#[test]
fn two_separate_doc_comments_are_counted_separately() {
    let text = "/// 第一行\n/// 第二行\npub fn compute_total() -> u8 {\n    1\n}\n\n/// 另一個\npub fn compute_count() -> u8 {\n    2\n}\n";
    let rule_names = collect_rule_names("crates/core/src/lib.rs", text);

    assert!(!rule_names.contains(&"comments".to_owned()));
}
