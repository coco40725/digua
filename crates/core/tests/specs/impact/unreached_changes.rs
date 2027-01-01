//! 功能：追出改動影響到哪裡
//! 規則：往上追不到任何入口的改動另外列出來

use digua_core::schema::EdgeKind;
use digua_core::trace::trace_impact;

use crate::support::{build_edge, build_snapshot, build_symbol, replace_body_hash};

/// 兩個方法互相呼叫、沒有入口用到，改動列成追不到入口
#[test]
fn change_without_entrypoint_is_unreached_even_with_recursion() {
    let symbols = vec![
        build_symbol("Parser.Read", "old"),
        build_symbol("Parser.Next", "same"),
    ];
    let edges = vec![
        build_edge("Parser.Read", "Parser.Next", EdgeKind::Calls),
        build_edge("Parser.Next", "Parser.Read", EdgeKind::Calls),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[0] = replace_body_hash(&head_symbols[0], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

    assert_eq!(report.unreached, ["Parser.Read"]);
}
