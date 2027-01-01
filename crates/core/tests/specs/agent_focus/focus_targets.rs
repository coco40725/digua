//! 功能：agent 聚焦
//! 規則：目標可以寫頁面或 API 的網址、資料表、類別或方法名稱

use digua_core::graph::CodeGraph;
use digua_core::query::{FocusTarget, TargetLookup, find_focus_target, list_target_nodes};

use crate::fixtures::feature_seeds::{
    RESOLVER, SERVICE_LOAD, SERVICE_SAVE, build_reporting_snapshot, build_view,
};
use crate::fixtures::query::{ORDER_SAVE, build_shop};
use crate::support::build_db_access;

/// 寫 `PUT /orders/{id}` 對到 API，寫 `card:` 開頭對到類別，寫不存在的名稱對不到
#[test]
fn focus_target_finds_a_route_or_a_card_and_misses_an_unknown_name() {
    let graph = CodeGraph::new(&build_shop());

    assert_eq!(
        find_focus_target(&graph, "PUT /orders/{id}"),
        TargetLookup::Found(FocusTarget::Route("PUT /orders/{id}".to_owned()))
    );
    assert_eq!(
        find_focus_target(&graph, "card:cs:Shop.OrderService"),
        TargetLookup::Found(FocusTarget::Card("cs:Shop.OrderService".to_owned()))
    );
    assert_eq!(find_focus_target(&graph, "Shipment"), TargetLookup::Missing);
}

/// 寫 orders，自動換成報告裡的 `shop.orders`；報告裡沒有的 payments 照原樣保留
#[test]
fn table_note_uses_the_qualified_name_the_report_shows() {
    let mut shop = build_shop();

    shop.db_access = vec![build_db_access(
        ORDER_SAVE,
        "UPDATE shop.orders SET total = 1",
    )];

    let graph = CodeGraph::new(&shop);

    assert_eq!(
        find_focus_target(&graph, "table:orders"),
        TargetLookup::Found(FocusTarget::Table("shop.orders".to_owned()))
    );
    assert_eq!(
        find_focus_target(&graph, "table:payments"),
        TargetLookup::Found(FocusTarget::Table("payments".to_owned()))
    );
}

/// 寫類別就涵蓋它的每個方法，寫 API 就對到那個入口，寫資料表就對到那張表
#[test]
fn card_target_covers_every_member_and_route_target_its_entrypoints() {
    let view = build_view(&build_reporting_snapshot());
    let card = FocusTarget::Card("cs:Shop.ReportService".to_owned());
    let route = FocusTarget::Route("Query.reports".to_owned());
    let table = FocusTarget::Table("orders".to_owned());

    assert_eq!(
        list_target_nodes(&view, &card),
        [SERVICE_LOAD, SERVICE_SAVE]
    );
    assert_eq!(list_target_nodes(&view, &route), [RESOLVER]);
    assert_eq!(list_target_nodes(&view, &table), ["table:orders"]);
}
