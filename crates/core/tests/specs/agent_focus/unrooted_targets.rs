//! 功能：agent 聚焦
//! 規則：往上找不到任何入口的起點，會特別列出來

use crate::fixtures::focus::{
    SERVICE, build_reporting_snapshot, build_seed_focus, build_source_view,
};
use crate::support::build_symbol;

/// 沒有人呼叫的 `Orphan.Run` 列為找不到入口，另一個起點不受影響
#[test]
fn seed_without_an_entrypoint_above_is_reported_as_unreached() {
    let mut snapshot = build_reporting_snapshot();

    snapshot
        .symbols
        .push(build_symbol("cs:Api:M:Shop.Orphan.Run", "orphan"));

    let view = build_source_view(&snapshot);
    let focus = build_seed_focus(&view, &["cs:Api:M:Shop.Orphan.Run", SERVICE]);

    assert_eq!(focus.unreached, ["cs:Api:M:Shop.Orphan.Run"]);
}
