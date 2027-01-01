//! 功能：文字摘要
//! 規則：沒有方法改到內容時，摘要直接寫沒有找到

use digua_core::ui_language::UiLanguage;

use crate::fixtures::summary::{render_changed_method, render_view_summary};
use crate::support::{build_snapshot, build_symbol};

/// 兩個版本一模一樣：總覽寫「沒有找到內容有改的 method」；有改的時候不會出現這句
#[test]
fn identical_versions_say_that_nothing_changed() {
    let snapshot = build_snapshot(vec![build_symbol("Service.Update", "same")], Vec::new());
    let unchanged = render_view_summary((&snapshot, &snapshot), UiLanguage::Chinese);
    let changed = render_changed_method(Vec::new());

    assert!(
        unchanged.contains("## 總覽\n\n沒有找到內容有改的 method。"),
        "{unchanged}"
    );
    assert!(!changed.contains("沒有找到內容有改"), "{changed}");
}
