//! 功能：從 SQL 找出讀寫哪張表
//! 規則：透過 `DbSet` 讀表時，先連到 `DbSet` 所在的類別；那個類別不在分析的專案裡，就直接連到資料表

use digua_core::trace::trace_impact;
use digua_core::view::architecture::{SystemUse, SystemUseKind};
use digua_core::view::{
    ReportInputs, ViewData, ViewEdgeKind, build_view_data, compose_report_extensions,
};

use crate::fixtures::system_map_edges::{KNOWN_DB_SET, SERVICE, build_shop, list_service_uses};

const FOREIGN_DB_SET: &str = "cs:Vendor.Data:P:Vendor.Data.VendorContext.Orders";

/// `DbSet` 在自己的專案裡，`OrderService` 連到 `ShopDbContext`，不直接連到 orders
#[test]
fn sql_through_a_db_set_of_a_known_project_goes_through_the_db_set() {
    let view = build_shop_view(KNOWN_DB_SET);
    let uses = list_service_uses(&view);

    assert!(!has_direct_read(&view));
    assert!(
        uses.iter()
            .any(|service_use| service_use.target == "class:cs:Shop.Api.ShopDbContext")
    );
}

/// `DbSet` 來自外部套件，`OrderService` 直接連到 orders，讀取的關係不會漏掉
#[test]
fn sql_through_a_db_set_outside_every_project_reads_the_table_directly() {
    let view = build_shop_view(FOREIGN_DB_SET);
    let direct_use = SystemUse {
        target: "table:orders".to_owned(),
        kind: SystemUseKind::Reads,
        member: Some("Load".to_owned()),
        target_member: None,
        registration: None,
        structural: false,
    };

    assert!(has_direct_read(&view));
    assert!(list_service_uses(&view).contains(&direct_use));
}

fn build_shop_view(db_set_id: &str) -> ViewData {
    let snapshot = build_shop(db_set_id);
    let report = trace_impact(&snapshot, &snapshot);
    let inputs = ReportInputs {
        traced_symbols: report.traced_symbols(),
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&snapshot, &snapshot, inputs);

    build_view_data(&report, (&snapshot, &snapshot), extensions)
}

fn has_direct_read(view: &ViewData) -> bool {
    view.edges.iter().any(|edge| {
        edge.from == SERVICE && edge.to == "table:orders" && edge.kind == ViewEdgeKind::Reads
    })
}
