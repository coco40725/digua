//! digua 的專案內部工具：`cargo xtask lint` 檢查 clippy 管不到的寫法規則。
#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

pub mod crate_layers;
pub mod line_index;
pub mod module_layers;
pub mod parsed_source;
pub mod rules;
pub mod source_kind;
pub mod verbs;
pub mod violation;

use parsed_source::ParsedSource;
use violation::Violation;

#[must_use]
pub fn lint_text(relative_path: &str, text: &str) -> Vec<Violation> {
    let source = ParsedSource::parse(relative_path, text);

    rules::collect_violations(&source)
}
