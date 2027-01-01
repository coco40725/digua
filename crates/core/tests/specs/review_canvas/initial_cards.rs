//! 功能：MR 審核的畫布
//! 規則：只看改動時，改動走得到的頁面、後端入口和資料表一開始就畫出來，中途的卡先不畫

use crate::fixtures::view_review::{PAGE_ROUTE, build_shop_view, find_page_unit};

/// 改了訂單服務，畫出 `/orders` 頁面、後端入口和 `orders` 表，路過的表格元件不在內
#[test]
fn changes_only_anchors_are_the_entries_and_ends_the_change_reaches() {
    let view = build_shop_view();
    let anchors = &find_page_unit(&view).unwrap().paths[0].anchor_cards;

    assert!(anchors.contains(&PAGE_ROUTE.to_owned()));
    assert!(anchors.contains(&"cs:Shop.OrderResolver".to_owned()));
    assert!(anchors.contains(&"table:orders".to_owned()));
    assert!(!anchors.contains(&"ts:web/src/OrderTable.tsx".to_owned()));
}
