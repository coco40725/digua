fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_closure_nesting(text: &str) -> bool {
    collect_rule_names("crates/core/src/lib.rs", text).contains(&"closure_nesting".to_owned())
}

#[test]
fn three_multiline_closures_are_rejected() {
    let text = "fn compute_total() {\n    run_outer(|outer| {\n        run_middle(|middle| {\n            run_inner(|inner| {\n                inner\n            })\n        })\n    })\n}\n";

    assert!(lint_closure_nesting(text));
}

#[test]
fn two_multiline_closures_are_accepted() {
    let text = "fn compute_total() {\n    run_outer(|outer| {\n        run_middle(|middle| {\n            middle\n        })\n    })\n}\n";

    assert!(!lint_closure_nesting(text));
}

#[test]
fn single_line_inner_closure_is_not_a_level() {
    let text = "fn compute_total() {\n    run_outer(|outer| {\n        run_middle(|middle| {\n            run_inner(|inner| inner)\n        })\n    })\n}\n";

    assert!(!lint_closure_nesting(text));
}
