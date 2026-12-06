fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_blank_lines(text: &str) -> bool {
    collect_rule_names("crates/core/src/lib.rs", text).contains(&"blank_line_steps".to_owned())
}

#[test]
fn statement_right_after_declarations_is_rejected() {
    assert!(lint_blank_lines(
        "fn compute_total() -> u8 {\n    let first = 1;\n    let second = 2;\n    first + second\n}\n"
    ));
}

#[test]
fn if_without_blank_line_before_is_rejected() {
    assert!(lint_blank_lines(
        "fn compute_total(flag: bool) {\n    compute_other();\n    if flag {\n        compute_other();\n    }\n}\n"
    ));
}

#[test]
fn statement_right_after_if_is_rejected() {
    assert!(lint_blank_lines(
        "fn compute_total(flag: bool) {\n    if flag {\n        compute_other();\n    }\n    compute_other();\n}\n"
    ));
}

#[test]
fn consecutive_declarations_then_blank_line_are_accepted() {
    assert!(!lint_blank_lines(
        "fn compute_total() -> u8 {\n    let first = 1;\n    let second = 2;\n\n    first + second\n}\n"
    ));
}

#[test]
fn single_tail_expression_is_accepted() {
    assert!(!lint_blank_lines("fn compute_total() -> u8 {\n    1\n}\n"));
}

#[test]
fn statements_on_the_same_line_are_accepted() {
    assert!(!lint_blank_lines(
        "fn compute_total() { compute_other(); compute_other(); }\n"
    ));
}
