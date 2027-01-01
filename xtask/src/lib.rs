//! digua 的專案內部工具：`cargo xtask lint` 檢查 clippy 管不到的寫法規則。
#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

pub mod crate_layers;
pub mod line_index;
pub mod module_layers;
pub mod parsed_source;
pub mod rules;
pub mod source_kind;
pub mod spec_catalog;
pub mod spec_example;
pub mod spec_group;
pub mod spec_label;
pub mod spec_outline;
pub mod verbs;
pub mod violation;

use parsed_source::ParsedSource;
use spec_catalog::SpecCatalog;
use violation::Violation;

#[must_use]
pub fn lint_text(relative_path: &str, text: &str) -> Vec<Violation> {
    let source = ParsedSource::parse(relative_path, text);

    rules::collect_violations(&source)
}

/// 跟 `lint_text` 一樣，再加上測試有沒有寫明功能、規則和例子。
#[must_use]
pub fn lint_file(relative_path: &str, text: &str, catalog: &SpecCatalog) -> Vec<Violation> {
    let source = ParsedSource::parse(relative_path, text);
    let mut violations = rules::collect_violations(&source);

    violations.extend(rules::test_specs::collect_violations(&source, catalog));

    violations
}
