//! 功能：入口清單和路線
//! 規則：清單照名稱排，不分大小寫；測試用的頁面排在最後並標成測試

use digua_core::schema::EntrypointKind;

use crate::fixtures::architecture_view::{build_backend_map, build_class, build_entry, build_view};

/// 測試頁 `/a-draft` 照字母該在最前面，結果排在 `/orders`、`/Orders`、`Zeta.Run` 後面
#[test]
fn catalog_puts_test_pages_last_and_sorts_labels_like_the_viewer() {
    let test_page = build_class("ts:web/tests/Draft.tsx", "web/tests/Draft.tsx", Vec::new());
    let page = build_class("ts:web/src/Orders.tsx", "web/src/Orders.tsx", Vec::new());
    let entrypoints = vec![
        build_entry(
            EntrypointKind::Page,
            "/a-draft",
            "ts:web/tests/Draft.tsx",
            "Draft",
        ),
        build_entry(
            EntrypointKind::Page,
            "/Orders",
            "ts:web/src/Orders.tsx",
            "Orders",
        ),
        build_entry(EntrypointKind::Job, "Zeta.Run", "cs:Web.tests.Zeta", "Run"),
        build_entry(
            EntrypointKind::Page,
            "/orders",
            "ts:web/src/Orders.tsx",
            "Orders",
        ),
    ];

    let view = build_view(build_backend_map(vec![test_page, page], entrypoints));

    let labels: Vec<(&str, bool)> = view
        .catalog
        .iter()
        .map(|entry| (entry.label.as_str(), entry.is_test))
        .collect();

    assert_eq!(
        labels,
        vec![
            ("/orders", false),
            ("/Orders", false),
            ("Zeta.Run", false),
            ("/a-draft", true)
        ]
    );
}
