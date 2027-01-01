//! 功能：MR 審核的路徑
//! 規則：改動落在哪些頁面的哪支 API 上，就列出那些路徑

use digua_core::trace::TouchedPathKind;

use crate::fixtures::touched_paths::{describe_paths, trace_changes};
use crate::fixtures::view_review::{SERVICE, build_shop_view, find_page_unit};

/// 改了讀訂單的服務，`/dashboard` 和 `/orders` 都列出 `Query.orders`
#[test]
fn change_in_backend_service_touches_every_page_calling_that_api() {
    let report = trace_changes(&["cs:OrderService.Load"]);

    assert_eq!(
        describe_paths(&report.touched_paths),
        [
            (
                TouchedPathKind::Api,
                "ts:page:/dashboard".to_owned(),
                "Query.orders".to_owned()
            ),
            (
                TouchedPathKind::Api,
                "ts:page:/orders".to_owned(),
                "Query.orders".to_owned()
            ),
        ]
    );
}

/// 只改前端的 `useOrders`，列出 `/orders` 的 `Query.orders`，不列沒用到它的 `/dashboard`
#[test]
fn frontend_only_change_still_lands_on_its_api_path() {
    let report = trace_changes(&["ts:useOrders"]);

    assert_eq!(
        describe_paths(&report.touched_paths),
        [(
            TouchedPathKind::Api,
            "ts:page:/orders".to_owned(),
            "Query.orders".to_owned()
        )]
    );
    assert_eq!(report.touched_paths[0].change_ids, ["ts:useOrders"]);
}

/// 改了訂單服務，`/orders` 頁面列出一條 API 路徑，標出這個改動和 `orders` 表
#[test]
fn page_unit_lists_the_api_path_that_reaches_the_change() {
    let view = build_shop_view();
    let unit = find_page_unit(&view).unwrap();
    let path = &unit.paths[0];

    assert_eq!(unit.title, "/orders");
    assert_eq!(path.kind, TouchedPathKind::Api);
    assert_eq!(path.change_keys, [SERVICE]);
    assert_eq!(unit.tables[0].table, "orders");
}
