//! 功能：文字摘要
//! 規則：追不到入口的改動另外列一段，沒人直接呼叫的建構子再分開列

use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::{render_changed_method, render_view_summary};
use crate::support;
use crate::support::{build_snapshot, replace_body_hash};

/// 沒有入口用到的服務方法，列在追不到入口的改動
#[test]
fn change_without_entrypoint_is_listed_as_unreached() {
    let summary = render_changed_method(Vec::new());

    assert!(summary.contains("## 追不到入口的改動（1）"), "{summary}");
    assert!(
        summary.contains("- `Shop.OrderService.Update`"),
        "{summary}"
    );
}

/// 改了沒人呼叫的建構子，列在由框架建立的建構子，不列進追不到入口
#[test]
fn constructor_without_callers_is_listed_as_framework_created() {
    let constructor = support::build_constructor("Repository..ctor", "old");
    let base = build_snapshot(vec![constructor.clone()], Vec::new());
    let head = build_snapshot(vec![replace_body_hash(&constructor, "new")], Vec::new());
    let summary = render_view_summary((&base, &head), UiLanguage::Chinese);

    assert!(
        summary.contains("## 由框架建立的建構子（1）\n\n- `Repository..ctor`（內容修改）"),
        "{summary}"
    );
    assert!(!summary.contains("追不到入口的改動"), "{summary}");
}
