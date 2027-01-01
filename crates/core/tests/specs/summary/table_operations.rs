//! 功能：文字摘要
//! 規則：會碰到的資料表分成寫入和只讀取，總覽只寫出寫入的表，讀取的寫張數

use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::render_view_summary;
use crate::support;
use crate::support::{build_snapshot, build_symbol, replace_body_hash};

/// 改動會修改 `shop.orders`，總覽那一列和資料表那一段都寫出來
#[test]
fn touched_tables_are_listed_for_the_change_and_the_report() {
    let symbols = vec![build_symbol(
        "cs:Shop:M:Shop.OrderService.Update(System.Int32)",
        "old",
    )];
    let mut base = build_snapshot(symbols.clone(), Vec::new());

    base.db_access = vec![support::build_db_access(
        "cs:Shop:M:Shop.OrderService.Update(System.Int32)",
        "UPDATE shop.orders SET total = 0",
    )];

    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&symbols[0], "new");

    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary
            .contains("## 這次會碰到的表（1）\n\n**會寫入的表（1）**\n\n- `shop.orders`（UPDATE）"),
        "{summary}"
    );
    assert!(
        summary.contains("| `Shop.OrderService.Update` | 內容修改 | — | `shop.orders`（UPDATE） |"),
        "{summary}"
    );
}

/// 改一張、讀兩張，總覽寫「另讀 2 張」，下面另有只讀取的表
#[test]
fn overview_lists_written_tables_and_counts_read_only_ones() {
    let symbols = vec![build_symbol("Service.Update", "old")];
    let mut base = build_snapshot(symbols.clone(), Vec::new());

    base.db_access = vec![
        support::build_db_access("Service.Update", "UPDATE shop.orders SET total = 0"),
        support::build_db_access("Service.Update", "SELECT name FROM shop.customers"),
        support::build_db_access("Service.Update", "SELECT rate FROM shop.taxes"),
    ];

    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&symbols[0], "new");

    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("| `shop.orders`（UPDATE）、另讀 2 張 |"),
        "{summary}"
    );
    assert!(summary.contains("**只讀取的表（2）**"), "{summary}");
}
