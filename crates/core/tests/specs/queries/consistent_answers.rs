//! 功能：用指令查報告
//! 規則：回答裡提到的方法，報告裡都有；從報告查和從新版程式的分析結果查，答案一樣

use std::collections::BTreeSet;

use digua_core::graph::CodeGraph;
use digua_core::query::{
    build_view_graph_index, describe_symbol, find_route, find_symbols, list_table_users,
};
use digua_core::trace::{trace_impact, trace_symbol_reach};
use digua_core::view::{ReportExtensions, ViewData, build_view_data};
use serde_json::{Value, json};

use crate::fixtures::view_query::{REPOSITORY, SERVICE, build_shop};

/// 把各種問題都問一遍，答案裡的每個方法都在報告裡
#[test]
fn every_symbol_a_query_answers_with_is_a_view_data_node() {
    let view = build_shop_view();
    let answer = answer_every_question(&build_view_graph_index(&view));
    let node_ids: BTreeSet<String> = view.nodes.iter().map(|node| node.id.clone()).collect();
    let mut answered_ids = BTreeSet::new();

    collect_symbol_ids(&answer, &mut answered_ids);

    assert!(answered_ids.contains(REPOSITORY));
    assert!(answered_ids.is_subset(&node_ids), "{answered_ids:?}");
}

/// 同樣的問題分別問報告和分析結果，答案完全相同
#[test]
fn queries_on_view_data_answer_like_queries_on_the_head_snapshot() {
    let head = build_shop("after");
    let view = build_shop_view();

    assert_eq!(
        answer_every_question(&build_view_graph_index(&view)),
        answer_every_question(&CodeGraph::new(&head))
    );
}

fn build_shop_view() -> ViewData {
    let base = build_shop("before");
    let head = build_shop("after");
    let report = trace_impact(&base, &head);

    build_view_data(&report, (&base, &head), ReportExtensions::default())
}

fn answer_every_question(graph: &CodeGraph) -> Value {
    let matches = find_symbols(graph, "Load");
    let reach = trace_symbol_reach(SERVICE, graph);

    json!({
        "matches": matches,
        "symbol": describe_symbol(graph, SERVICE),
        "impact": { "entrypoints": reach.entrypoints, "tables": reach.tables },
        "table": list_table_users(graph, "orders"),
        "page": find_route(graph, "/orders"),
        "api": find_route(graph, "Query.orders"),
    })
}

fn collect_symbol_ids(answer: &Value, symbol_ids: &mut BTreeSet<String>) {
    match answer {
        Value::String(text) if text.starts_with("cs:") || text.starts_with("ts:") => {
            symbol_ids.insert(text.clone());
        }
        Value::Array(items) => items
            .iter()
            .for_each(|item| collect_symbol_ids(item, symbol_ids)),
        Value::Object(fields) => fields
            .values()
            .for_each(|field| collect_symbol_ids(field, symbol_ids)),
        _ => {}
    }
}
