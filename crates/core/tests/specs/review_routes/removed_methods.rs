//! 功能：MR 審核的路徑
//! 規則：刪掉的方法用舊版本找出它原本在哪條路徑上

use digua_core::trace::trace_impact;

use crate::fixtures::touched_paths::build_shop_snapshot;

/// 刪掉前端的 `useLegacy`，仍然列出它原本所在的 `Query.orders`，前端和後端的連線都取自舊版本
#[test]
fn removed_method_is_matched_on_the_base_routes() {
    let report = trace_impact(&build_shop_snapshot(true), &build_shop_snapshot(false));
    let removed = &report.touched_paths[0];

    assert_eq!(report.touched_paths.len(), 1);
    assert!(removed.from_base);
    assert_eq!(removed.route, "Query.orders");
    assert!(
        removed
            .frontend_edges
            .iter()
            .any(|edge| edge.to == "ts:useLegacy")
    );
    assert!(
        removed
            .backend_edges
            .iter()
            .any(|edge| edge.from == "cs:Query.orders" && edge.to == "cs:OrderService.Load")
    );
}
