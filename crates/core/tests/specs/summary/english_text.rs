//! 功能：文字摘要
//! 規則：選英文時整份摘要都是英文

use digua_core::schema::{EdgeKind, EntrypointKind};
use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::render_view_summary;
use crate::support;
use crate::support::{build_edge, build_snapshot, build_symbol, replace_body_hash};

/// 改了兩個方法、碰到一張表的英文摘要裡，找不到任何中文字和全形標點
#[test]
fn english_summary_has_no_chinese_left() {
    let symbols = vec![
        support::build_typed_entrypoint("Controller.Put", "PUT /orders", EntrypointKind::Http),
        build_symbol("Service.Update", "old"),
        build_symbol("Service.Unused", "old"),
    ];
    let edges = vec![build_edge(
        "Controller.Put",
        "Service.Update",
        EdgeKind::Calls,
    )];
    let mut base = build_snapshot(symbols.clone(), edges.clone());

    base.db_access = vec![support::build_db_access(
        "Service.Update",
        "UPDATE shop.orders SET total = 0",
    )];

    let mut head = base.clone();

    head.symbols[1] = replace_body_hash(&symbols[1], "new");
    head.symbols[2] = replace_body_hash(&symbols[2], "new");

    let summary = render_view_summary((&base, &head), UiLanguage::English);

    assert!(
        summary.contains("| `Service.Update` | modified | HTTP 1 | `shop.orders` (UPDATE) |"),
        "{summary}"
    );
    assert!(summary.contains("- HTTP (1): `PUT /orders`"), "{summary}");
    assert!(
        summary.contains("## Changes that reach no entry point (1)"),
        "{summary}"
    );
    assert!(!summary.chars().any(is_chinese_text), "{summary}");
}

fn is_chinese_text(character: char) -> bool {
    [
        '\u{3000}'..='\u{303f}',
        '\u{4e00}'..='\u{9fff}',
        '\u{ff00}'..='\u{ffef}',
    ]
    .iter()
    .any(|range| range.contains(&character))
}
