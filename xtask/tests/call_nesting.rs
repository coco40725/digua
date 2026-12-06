fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_call_nesting(body: &str) -> bool {
    let text = format!("fn compute_total() -> u8 {{\n    {body}\n}}\n");

    collect_rule_names("crates/core/src/lib.rs", &text).contains(&"call_nesting".to_owned())
}

#[test]
fn three_nested_calls_are_rejected() {
    assert!(lint_call_nesting("compute_a(compute_b(compute_c(1)))"));
}

#[test]
fn two_nested_calls_are_accepted() {
    assert!(!lint_call_nesting("compute_a(compute_b(1))"));
}

#[test]
fn method_chain_is_not_nesting() {
    assert!(!lint_call_nesting("source.read().parse().compute()"));
}

#[test]
fn constructors_do_not_count_as_a_level() {
    assert!(!lint_call_nesting("Some(compute_a(compute_b(1)))"));
}

#[test]
fn closure_body_starts_counting_again() {
    assert!(!lint_call_nesting(
        "compute_a(compute_b(|value| compute_c(compute_d(value))))"
    ));
}

#[test]
fn nested_method_call_arguments_are_rejected() {
    assert!(lint_call_nesting("source.apply(compute_b(compute_c(1)))"));
}
