//! 功能：追出改動影響到哪裡
//! 規則：改動往下走得到的資料表都列出來，走不到的不列

use digua_core::schema::{EdgeKind, Snapshot};
use digua_core::trace::sql::SqlOperation;
use digua_core::trace::trace_impact;

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, replace_body_hash,
};

/// 改了服務，中間隔著介面，仍然列出它修改的 `shop.orders`
#[test]
fn table_behind_an_interface_is_reached_from_the_change() {
    let report = trace_impact(
        &build_service_snapshot("old"),
        &build_service_snapshot("new"),
    );
    let tables: Vec<(&str, &[SqlOperation])> = report.changes[0]
        .tables
        .iter()
        .map(|table| (table.table.as_str(), table.operations.as_slice()))
        .collect();

    assert_eq!(tables, [("shop.orders", [SqlOperation::Update].as_slice())]);
}

/// 改動沒呼叫寫稽核記錄的方法，`shop.audit_log` 不列
#[test]
fn table_not_reachable_from_the_change_is_not_reported() {
    let report = trace_impact(
        &build_service_snapshot("old"),
        &build_service_snapshot("new"),
    );

    assert!(
        report
            .tables
            .iter()
            .all(|table| table.table != "shop.audit_log"),
        "{:?}",
        report.tables
    );
}

/// 同一張訂單表有人讀、有人改，報告只列一次，寫上讀取和修改
#[test]
fn report_merges_operations_on_the_same_table() {
    let mut base = build_service_snapshot("old");
    let mut head = build_service_snapshot("new");

    for snapshot in [&mut base, &mut head] {
        snapshot.db_access.push(build_db_access(
            "Service.Update",
            "SELECT total FROM shop.orders",
        ));
    }

    head.symbols[2] = replace_body_hash(&head.symbols[2], "changed");

    let report = trace_impact(&base, &head);
    let orders = report
        .tables
        .iter()
        .find(|table| table.table == "shop.orders")
        .unwrap();

    assert_eq!(
        orders.operations,
        [SqlOperation::Select, SqlOperation::Update]
    );
}

fn build_service_snapshot(service_hash: &str) -> Snapshot {
    let symbols = vec![
        build_symbol("Service.Update", service_hash),
        build_symbol("IRepository.Save", "interface"),
        build_symbol("Repository.Save", "same"),
        build_symbol("AuditLog.Write", "same"),
    ];
    let edges = vec![
        build_edge("Service.Update", "IRepository.Save", EdgeKind::Calls),
        build_edge("IRepository.Save", "Repository.Save", EdgeKind::Implements),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![
        build_db_access(
            "Repository.Save",
            "UPDATE shop.orders SET total = @Total WHERE id = @Id",
        ),
        build_db_access(
            "AuditLog.Write",
            "INSERT INTO shop.audit_log (id) VALUES (@Id)",
        ),
    ];

    snapshot
}
