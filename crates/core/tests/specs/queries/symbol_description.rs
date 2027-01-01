//! 功能：用指令查報告
//! 規則：查一個方法，列出直接呼叫它的、它直接呼叫的、它自己讀寫的資料表，還有它的說明

use digua_core::graph::CodeGraph;
use digua_core::query::{build_view_graph_index, describe_symbol};
use digua_core::schema::SymbolDoc;
use digua_core::trace::trace_impact;
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};

use crate::fixtures::query::{ORDER_LOAD, ORDER_SAVE};
use crate::fixtures::{query, view_query};
use crate::support::build_symbol;

/// `OrderService.Load` 往上一層是 `OrderController.Update`，往下一層是 `OrderRepository.Save`；orders 只列在 Save 上，不列在 Load 上
#[test]
fn description_lists_one_level_up_and_down_and_its_own_tables() {
    let graph = CodeGraph::new(&query::build_shop());
    let service = describe_symbol(&graph, ORDER_LOAD).unwrap();
    let repository = describe_symbol(&graph, ORDER_SAVE).unwrap();
    let names_above: Vec<&str> = service
        .callers
        .iter()
        .map(|caller| caller.name.as_str())
        .collect();
    let names_below: Vec<&str> = service
        .callees
        .iter()
        .map(|callee| callee.name.as_str())
        .collect();
    let repository_tables: Vec<&str> = repository
        .tables
        .iter()
        .map(|table| table.table.as_str())
        .collect();

    assert_eq!(names_above, ["OrderController.Update"]);
    assert_eq!(names_below, ["OrderRepository.Save"]);
    assert_eq!(service.tables.len(), 0);
    assert_eq!(repository_tables, ["orders"]);
    assert_eq!(describe_symbol(&graph, "cs:Api:M:Missing"), None);
}

/// 沒被改動影響到的方法，也查得到它的說明
#[test]
fn symbol_query_returns_the_doc_of_a_symbol_off_every_impact_path() {
    let unused = "cs:Api:M:Shop.Unused.Run";
    let mut base = view_query::build_shop("before");
    let mut head = view_query::build_shop("after");
    let mut documented = build_symbol(unused, "same");

    documented.doc = Some(SymbolDoc {
        summary: Some("runs nothing".to_owned()),
        signature: None,
        params: Vec::new(),
        returns: None,
    });
    base.symbols.push(documented.clone());
    head.symbols.push(documented);

    let report = trace_impact(&base, &head);
    let inputs = ReportInputs {
        traced_symbols: report.traced_symbols(),
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&base, &head, inputs);
    let view = build_view_data(&report, (&base, &head), extensions);
    let description = describe_symbol(&build_view_graph_index(&view), unused).unwrap();

    assert!(!report.traced_symbols().contains(unused));
    assert_eq!(
        description.doc.and_then(|doc| doc.summary).as_deref(),
        Some("runs nothing")
    );
}
