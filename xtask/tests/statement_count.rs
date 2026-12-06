fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn build_function(name: &str, statement_count: usize, attribute: &str) -> String {
    let statements = "    let total = 1;\n\n".repeat(statement_count);

    format!("{attribute}fn {name}() {{\n{statements}}}\n")
}

#[test]
fn sixteen_statements_in_production_are_rejected() {
    let text = build_function("compute_total", 16, "");

    assert!(
        collect_rule_names("crates/core/src/lib.rs", &text).contains(&"statement_count".to_owned())
    );
}

#[test]
fn fifteen_statements_in_production_are_accepted() {
    let text = build_function("compute_total", 15, "");

    assert!(
        !collect_rule_names("crates/core/src/lib.rs", &text)
            .contains(&"statement_count".to_owned())
    );
}

#[test]
fn twenty_statements_in_test_function_are_accepted() {
    let text = build_function("totals_are_summed", 20, "#[test]\n");

    assert!(
        !collect_rule_names("crates/core/src/lib.rs", &text)
            .contains(&"statement_count".to_owned())
    );
}

#[test]
fn twenty_one_statements_in_tests_directory_are_rejected() {
    let text = build_function("totals_are_summed", 21, "");

    assert!(
        collect_rule_names("crates/core/tests/compare.rs", &text)
            .contains(&"statement_count".to_owned())
    );
}
