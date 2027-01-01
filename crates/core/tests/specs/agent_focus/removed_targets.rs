//! 功能：agent 聚焦
//! 規則：改動裡已經刪掉的方法，不能當成聚焦的目標

use digua_core::query::{FocusTarget, list_target_nodes};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::feature_seeds::{SERVICE_LOAD, SERVICE_SAVE, build_reporting_snapshot};

/// 新版刪掉 `ReportService` 的 Save：用它當目標對不到，用整個類別當目標只剩 Load
#[test]
fn removed_method_is_not_a_target() {
    let base = build_reporting_snapshot();
    let mut head = base.clone();

    head.symbols.retain(|symbol| symbol.id != SERVICE_SAVE);

    let report = trace_impact(&base, &head);
    let view = build_view_data(&report, (&base, &head), ReportExtensions::default());

    assert!(view.nodes.iter().any(|node| node.id == SERVICE_SAVE));
    assert_eq!(
        list_target_nodes(&view, &FocusTarget::Symbol(SERVICE_SAVE.to_owned())),
        [] as [String; 0]
    );
    assert_eq!(
        list_target_nodes(
            &view,
            &FocusTarget::Card("cs:Shop.ReportService".to_owned())
        ),
        [SERVICE_LOAD]
    );
}
