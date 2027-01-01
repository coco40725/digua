use xtask::lint_file;
use xtask::parsed_source::ParsedSource;
use xtask::rules::test_specs::list_shared_rules;
use xtask::spec_catalog::SpecCatalog;
use xtask::spec_group::SpecGroup;
use xtask::spec_outline::render_outline;

const FEATURES: &str = r#"[{ "area": "系統架構", "name": "搜尋", "folder": "search" }, { "area": "檢核", "name": "測試覆蓋", "folder": "test-coverage" }]"#;
const SPEC_PATH: &str = "crates/core/tests/specs/search/prefix.rs";
const LABEL: &str = "//! 功能：搜尋\n//! 規則：打開頭就找得到\n\n";
const EXAMPLE: &str = "/// 打 `rep`：找得到報告\n#[test]\nfn finds_it() {}\n";

fn collect_messages(path: &str, text: &str, pending: &str) -> Vec<String> {
    let catalog = SpecCatalog::parse(FEATURES, pending).unwrap_or_default();

    lint_file(path, text, &catalog)
        .into_iter()
        .filter(|violation| violation.rule == "test_specs")
        .map(|violation| violation.message)
        .collect()
}

fn count_violations(path: &str, text: &str) -> usize {
    collect_messages(path, text, "").len()
}

#[test]
fn file_naming_feature_rule_and_example_is_accepted() {
    assert_eq!(count_violations(SPEC_PATH, &format!("{LABEL}{EXAMPLE}")), 0);
}

#[test]
fn file_without_a_label_is_rejected() {
    assert_eq!(count_violations(SPEC_PATH, EXAMPLE), 1);
}

#[test]
fn label_missing_its_rule_line_is_rejected() {
    let text = format!("//! 功能：搜尋\n\n{EXAMPLE}");

    assert_eq!(count_violations(SPEC_PATH, &text), 1);
}

#[test]
fn feature_outside_the_list_is_rejected() {
    let text = format!("//! 功能：找東西\n//! 規則：打開頭就找得到\n\n{EXAMPLE}");

    assert_eq!(count_violations(SPEC_PATH, &text), 1);
}

#[test]
fn rule_file_outside_its_feature_folder_is_rejected() {
    let text = format!("{LABEL}{EXAMPLE}");

    assert_eq!(count_violations("crates/core/tests/prefix.rs", &text), 1);
}

#[test]
fn hyphen_in_a_feature_folder_becomes_an_underscore() {
    let text = format!("//! 功能：測試覆蓋\n//! 規則：有測到才算\n\n{EXAMPLE}");
    let path = "crates/core/tests/specs/test_coverage/covered.rs";

    assert_eq!(count_violations(path, &text), 0);
}

#[test]
fn every_test_needs_its_own_chinese_example() {
    let text = format!(
        "{LABEL}{EXAMPLE}\n#[test]\nfn silent() {{}}\n\n/// finds the report\n#[test]\nfn english() {{}}\n"
    );

    assert_eq!(count_violations(SPEC_PATH, &text), 2);
}

#[test]
fn plain_test_names_one_of_the_three_kinds() {
    let path = "crates/core/tests/layout.rs";
    let plain = "//! 不是規則：計算細節\n\n#[test]\nfn adds() {}\n";
    let unknown = "//! 不是規則：其他\n\n#[test]\nfn adds() {}\n";

    assert_eq!(count_violations(path, plain), 0);
    assert_eq!(count_violations(path, unknown), 1);
}

#[test]
fn module_in_production_source_is_checked_like_a_file() {
    let path = "crates/cli/src/search.rs";
    let labelled = "/// 功能：搜尋\n/// 規則：打開頭就找得到\n#[cfg(test)]\nmod prefix_tests {\n    /// 打 `rep`：找得到報告\n    #[test]\n    fn finds_it() {}\n}\n";
    let unlabelled = "#[cfg(test)]\nmod tests {\n    #[test]\n    fn finds_it() {}\n}\n";

    assert_eq!(count_violations(path, labelled), 0);
    assert_eq!(count_violations(path, unlabelled), 1);
}

#[test]
fn test_file_without_a_label_may_label_each_module() {
    let module = "mod calculations {\n#[test]\nfn adds() {}\n}\n";
    let labelled = format!("/// 不是規則：計算細節\n{module}");
    let path = "crates/core/tests/graph.rs";

    assert_eq!(count_violations(path, &labelled), 0);
    assert_eq!(count_violations(path, module), 1);
    assert_eq!(
        count_violations(path, &format!("{labelled}\n#[test]\nfn loose() {{}}\n")),
        1
    );
}

#[test]
fn support_file_without_tests_needs_no_label() {
    let path = "crates/core/tests/support/mod.rs";

    assert_eq!(count_violations(path, "pub fn build_report() {}\n"), 0);
}

#[test]
fn pending_file_is_skipped_until_it_is_rewritten() {
    let rewritten = format!("{LABEL}{EXAMPLE}");

    assert_eq!(collect_messages(SPEC_PATH, EXAMPLE, SPEC_PATH).len(), 0);
    assert_eq!(collect_messages(SPEC_PATH, &rewritten, SPEC_PATH).len(), 1);
}

#[test]
fn rule_shared_by_two_features_is_listed() {
    let collect_groups = |feature: &str| {
        let text = format!("//! 功能：{feature}\n//! 規則：打開頭就找得到\n\n{EXAMPLE}");

        SpecGroup::collect(&ParsedSource::parse(SPEC_PATH, &text))
    };
    let same_feature = [collect_groups("搜尋"), collect_groups("搜尋")].concat();
    let two_features = [collect_groups("搜尋"), collect_groups("測試覆蓋")].concat();

    assert_eq!(list_shared_rules(&same_feature).len(), 0);
    assert_eq!(list_shared_rules(&two_features), ["打開頭就找得到"]);
}

#[test]
fn outline_nests_examples_under_rules_under_features() {
    let source = ParsedSource::parse(SPEC_PATH, &format!("{LABEL}{EXAMPLE}"));

    assert_eq!(
        render_outline(&SpecGroup::collect(&source)),
        "# 搜尋\n\n- 打開頭就找得到\n  - 打 `rep`：找得到報告\n"
    );
}
