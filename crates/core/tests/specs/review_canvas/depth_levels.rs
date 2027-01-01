//! 功能：MR 審核的畫布
//! 規則：前端和後端各自從第一張卡往下算層數，頁面卡不算

use crate::fixtures::view_review::{PAGE_ROUTE, build_shop_view, find_page_unit};

/// 前端的頁面元件是第 0 層、表格是第 1 層；後端的入口類別是第 0 層、存取資料的類別是第 2 層
#[test]
fn depth_counts_from_the_first_card_of_each_region() {
    let view = build_shop_view();
    let depths = &find_page_unit(&view).unwrap().paths[0].card_depths;

    assert_eq!(depths.get("ts:web/src/OrdersPage.tsx"), Some(&0));
    assert_eq!(depths.get("ts:web/src/OrderTable.tsx"), Some(&1));
    assert_eq!(depths.get("cs:Shop.OrderResolver"), Some(&0));
    assert_eq!(depths.get("cs:Shop.OrderRepository"), Some(&2));
    assert_eq!(depths.get(PAGE_ROUTE), None);
}
