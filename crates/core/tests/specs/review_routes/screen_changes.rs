//! 功能：MR 審核的路徑
//! 規則：沒落在任何 API 上的前端改動，同一頁合成一條畫面路徑

use digua_core::trace::TouchedPathKind;

use crate::fixtures::touched_paths::trace_changes;

/// 改了頁尾和頁尾的連結，合成一條，兩者之間的連線也在上面
#[test]
fn ui_components_off_every_api_path_become_one_screen_path() {
    let report = trace_changes(&["ts:Footer", "ts:FooterLink"]);
    let screen = &report.touched_paths[0];

    assert_eq!(report.touched_paths.len(), 1);
    assert_eq!(screen.kind, TouchedPathKind::Screen);
    assert_eq!(screen.change_ids, ["ts:Footer", "ts:FooterLink"]);
    assert!(
        screen
            .frontend_edges
            .iter()
            .any(|edge| edge.from == "ts:Footer" && edge.to == "ts:FooterLink")
    );
}
