fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_imports(relative_path: &str, text: &str) -> bool {
    collect_rule_names(relative_path, text).contains(&"import_direction".to_owned())
}

#[test]
fn lower_layer_importing_higher_layer_is_rejected() {
    assert!(lint_imports(
        "crates/core/src/schema/symbol.rs",
        "use crate::impact::Trace;\n"
    ));
}

#[test]
fn higher_layer_importing_lower_layer_is_accepted() {
    assert!(!lint_imports(
        "crates/core/src/impact/trace.rs",
        "use crate::schema::Symbol;\n"
    ));
}

#[test]
fn same_layer_sibling_import_is_rejected() {
    assert!(lint_imports(
        "crates/core/src/sql/parser.rs",
        "use crate::compare::Comparison;\n"
    ));
}

#[test]
fn import_inside_own_module_is_accepted() {
    assert!(!lint_imports(
        "crates/core/src/impact/trace.rs",
        "use crate::impact::graph::CallGraph;\n"
    ));
}

#[test]
fn unregistered_module_is_rejected() {
    assert!(lint_imports(
        "crates/core/src/report/summary.rs",
        "use crate::schema::Symbol;\n"
    ));
}

#[test]
fn path_in_expression_is_checked() {
    let text = "fn compute_total() -> u8 {\n    crate::impact::compute_depth()\n}\n";

    assert!(lint_imports("crates/core/src/schema/symbol.rs", text));
}

#[test]
fn grouped_use_is_checked() {
    let text = "use crate::{schema::Symbol, impact::Trace};\n";

    assert!(lint_imports("crates/core/src/compare/comparison.rs", text));
}

#[test]
fn grouped_use_of_lower_layers_is_accepted() {
    let text = "use crate::{schema::Symbol, sql::Statement};\n";

    assert!(!lint_imports("crates/core/src/impact/trace.rs", text));
}

#[test]
fn module_root_may_import_registered_module() {
    assert!(!lint_imports(
        "crates/core/src/lib.rs",
        "use impact::Trace;\n"
    ));
}

#[test]
fn integration_tests_are_out_of_scope() {
    assert!(!lint_imports(
        "crates/core/tests/compare.rs",
        "use crate::impact::Trace;\n"
    ));
}
