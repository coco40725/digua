//! 功能：用指令查報告
//! 規則：名稱對到超過 20 個方法時，候選只列前 20 個

use digua_core::graph::CodeGraph;
use digua_core::query::find_symbols;
use digua_core::schema::Symbol;

use crate::support::{build_snapshot, build_symbol};

/// 21 個方法的名稱都含 `Load`：照名稱排，列出前 20 個
#[test]
fn the_first_twenty_matches_are_listed() {
    let symbols: Vec<Symbol> = (1..=21)
        .map(|index| Symbol {
            name: format!("Service{index:02}.Load"),
            ..build_symbol(&format!("cs:Service{index:02}.Load"), "same")
        })
        .collect();
    let matches = find_symbols(
        &CodeGraph::new(&build_snapshot(symbols, Vec::new())),
        "load",
    );

    assert_eq!(matches.len(), 20);
    assert_eq!(matches[19].name, "Service20.Load");
}
