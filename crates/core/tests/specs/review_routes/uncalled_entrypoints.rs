//! 功能：MR 審核的路徑
//! 規則：沒有頁面呼叫的後端入口，改到時自己列成一條入口路徑

use digua_core::trace::TouchedPathKind;

use crate::fixtures::touched_paths::{describe_paths, trace_changes};

/// 改了清理排程執行的方法，列出 `Cleanup` 這條，不屬於任何頁面
#[test]
fn backend_entry_no_page_calls_becomes_an_entry_path() {
    let report = trace_changes(&["cs:Cleanup.Run"]);

    assert_eq!(
        describe_paths(&report.touched_paths),
        [(TouchedPathKind::Entry, String::new(), "Cleanup".to_owned())]
    );
    assert_eq!(report.touched_paths[0].entry_ids, ["cs:Job.Cleanup"]);
}
