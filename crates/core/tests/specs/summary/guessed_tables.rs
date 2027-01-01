//! 功能：文字摘要
//! 規則：SQL 讀不懂、靠關鍵字猜出來的表，摘要會註明

use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::render_view_summary;
use crate::support::{build_db_access, build_snapshot, build_symbol, replace_body_hash};

/// 修改 `shop.orders` 的 SQL 讀不懂，表名後面註明是推測；讀得懂的 `shop.stock` 沒有註明
#[test]
fn guessed_table_says_so_next_to_its_operation() {
    let mut base = build_snapshot(vec![build_symbol("Service.Update", "old")], Vec::new());

    base.db_access = vec![
        build_db_access(
            "Service.Update",
            "UPDATE shop.orders SET total = 0 WHERE id = ? ???",
        ),
        build_db_access("Service.Update", "UPDATE shop.stock SET total = 0"),
    ];

    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&head.symbols[0], "new");

    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("- `shop.orders`（UPDATE，SQL 解析失敗，依關鍵字推測）"),
        "{summary}"
    );
    assert!(summary.contains("- `shop.stock`（UPDATE）"), "{summary}");
}
