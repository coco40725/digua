//! 功能：追出改動影響到哪裡
//! 規則：往下最多追 5000 個方法，超過的不追

use digua_core::schema::{EdgeKind, Snapshot};
use digua_core::trace::trace_impact;

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, replace_body_hash,
};

/// 從改到的方法一路往下呼叫：第 5000 個方法讀的表有列，第 5001 個讀的沒有
#[test]
fn tables_past_the_five_thousandth_method_are_left_out() {
    let base = build_chain(5001);
    let mut head = base.clone();

    head.symbols[0] = replace_body_hash(&head.symbols[0], "changed");

    let report = trace_impact(&base, &head);
    let tables: Vec<&str> = report
        .tables
        .iter()
        .map(|table| table.table.as_str())
        .collect();

    assert_eq!(tables, ["shop.last_reached"]);
}

fn build_chain(length: usize) -> Snapshot {
    let ids: Vec<String> = (1..=length).map(|index| format!("Step{index}")).collect();
    let symbols = ids.iter().map(|id| build_symbol(id, "same")).collect();
    let edges = ids
        .windows(2)
        .map(|pair| build_edge(&pair[0], &pair[1], EdgeKind::Calls))
        .collect();
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![
        build_db_access("Step5000", "SELECT id FROM shop.last_reached"),
        build_db_access("Step5001", "SELECT id FROM shop.too_far"),
    ];

    snapshot
}
