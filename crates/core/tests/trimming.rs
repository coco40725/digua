mod support;

use std::collections::BTreeSet;

use digua_core::schema::{EdgeKind, ProjectEntry, ProjectStatus, Snapshot, Symbol, SymbolDoc};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::SystemClass;
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};
use support::{build_edge, build_entrypoint, build_snapshot, build_symbol, replace_body_hash};

const CONTROLLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderController.Update";
const SERVICE_UPDATE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.UpdateAsync";
const SERVICE_OTHER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Other";
const REPORT_BUILD: &str = "cs:Shop.Api:M:Shop.Api.Reports.ReportService.Build";
const REMOVED_HELPER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Validate";

fn build_documented(id: &str, signature: &str) -> Symbol {
    let owner_and_member = id.rsplitn(3, '.').take(2).collect::<Vec<&str>>();

    Symbol {
        name: format!("{}.{}", owner_and_member[1], owner_and_member[0]),
        doc: Some(SymbolDoc {
            summary: Some(format!("{signature} 的說明")),
            signature: Some(signature.to_owned()),
            params: Vec::new(),
            returns: None,
        }),
        ..build_symbol(id, "same")
    }
}

fn build_shop_snapshot(extra_symbols: Vec<Symbol>) -> Snapshot {
    let mut symbols = vec![
        build_documented(CONTROLLER, "Update"),
        build_documented(SERVICE_UPDATE, "UpdateAsync"),
        build_documented(SERVICE_OTHER, "Other"),
        build_documented(REPORT_BUILD, "Build"),
    ];

    symbols.extend(extra_symbols);

    let edges = vec![
        build_edge(CONTROLLER, SERVICE_UPDATE, EdgeKind::Calls),
        build_edge(REPORT_BUILD, SERVICE_OTHER, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![ProjectEntry {
        path: "api/Shop.Api.csproj".to_owned(),
        assembly: Some("Shop.Api".to_owned()),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    snapshot
}

fn build_traced_inputs(traced_symbols: &[&str]) -> ReportInputs {
    ReportInputs {
        traced_symbols: traced_symbols.iter().map(|id| (*id).to_owned()).collect(),
        ..ReportInputs::default()
    }
}

fn find_class(classes: &[SystemClass], key: &str) -> Option<SystemClass> {
    classes.iter().find(|class| class.key == key).cloned()
}

fn list_classes(base: &Snapshot, head: &Snapshot, traced_symbols: &[&str]) -> Vec<SystemClass> {
    let report = trace_impact(base, head);
    let extensions = compose_report_extensions(base, head, build_traced_inputs(traced_symbols));
    let view = build_view_data(&report, (base, head), extensions);

    view.architecture
        .into_iter()
        .flat_map(|architecture| architecture.map.projects)
        .flat_map(|project| project.modules)
        .flat_map(|module| module.classes)
        .collect()
}

#[test]
fn docs_cover_every_symbol_not_only_the_traced_paths() {
    let head = build_shop_snapshot(Vec::new());
    let extensions = compose_report_extensions(
        &head,
        &head,
        build_traced_inputs(&[CONTROLLER, SERVICE_UPDATE]),
    );
    let documented: Vec<&str> = extensions.docs.keys().map(String::as_str).collect();

    assert!(documented.contains(&CONTROLLER));
    assert!(documented.contains(&SERVICE_OTHER));
    assert!(documented.contains(&REPORT_BUILD));
}

#[test]
fn doc_of_a_removed_symbol_is_kept() {
    let base = build_shop_snapshot(vec![build_documented(REMOVED_HELPER, "Validate")]);
    let head = build_shop_snapshot(Vec::new());
    let extensions =
        compose_report_extensions(&base, &head, build_traced_inputs(&[REMOVED_HELPER]));
    let documented: Vec<&str> = extensions.docs.keys().map(String::as_str).collect();

    assert!(documented.contains(&REMOVED_HELPER));
}

#[test]
fn class_with_a_traced_member_keeps_every_member_doc() {
    let head = build_shop_snapshot(Vec::new());
    let classes = list_classes(&head, &head, &[SERVICE_UPDATE]);
    let service = find_class(&classes, "cs:Shop.Api.Orders.OrderService").unwrap();

    assert_eq!(
        service.member_signatures.keys().collect::<Vec<&String>>(),
        ["Other", "UpdateAsync"]
    );
    assert_eq!(service.member_summaries.len(), 2);
}

#[test]
fn class_without_a_traced_member_keeps_names_and_uses_but_drops_member_docs() {
    let head = build_shop_snapshot(Vec::new());
    let classes = list_classes(&head, &head, &[SERVICE_UPDATE]);
    let report_service = find_class(&classes, "cs:Shop.Api.Reports.ReportService").unwrap();

    assert_eq!(report_service.members, ["Build"]);
    assert_eq!(report_service.uses.len(), 1);
    assert!(report_service.member_signatures.is_empty());
    assert!(report_service.member_summaries.is_empty());
}

#[test]
fn traced_symbols_are_the_changes_and_the_symbols_on_their_paths() {
    let symbols = vec![
        build_entrypoint("Controller.Put", "PUT /orders"),
        build_symbol("Service.Update", "old"),
        build_entrypoint("Controller.Get", "GET /reports"),
        build_symbol("Report.Build", "same"),
    ];
    let edges = vec![
        build_edge("Controller.Put", "Service.Update", EdgeKind::Calls),
        build_edge("Controller.Get", "Report.Build", EdgeKind::Calls),
    ];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

    assert_eq!(
        report.traced_symbols(),
        BTreeSet::from(["Controller.Put".to_owned(), "Service.Update".to_owned()])
    );
}

#[test]
fn traced_symbols_keep_the_callers_drawn_for_a_change_that_reaches_no_entrypoint() {
    let symbols = vec![
        build_symbol("Helper.Format", "old"),
        build_symbol("Helper.Caller", "same"),
        build_entrypoint("Controller.Get", "GET /reports"),
    ];
    let edges = vec![build_edge(
        "Helper.Caller",
        "Helper.Format",
        EdgeKind::Calls,
    )];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[0] = replace_body_hash(&head_symbols[0], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));

    assert_eq!(
        report.traced_symbols(),
        BTreeSet::from(["Helper.Caller".to_owned(), "Helper.Format".to_owned()])
    );
}

#[test]
fn traced_symbols_keep_changes_and_paths_left_out_of_a_truncated_graph() {
    let callers: Vec<String> = (0..3000)
        .map(|index| format!("a.Caller{index:04}"))
        .collect();
    let mut symbols: Vec<Symbol> = callers.iter().map(|id| build_symbol(id, "same")).collect();
    let mut edges: Vec<_> = callers
        .iter()
        .map(|id| build_edge(id, "z.Change", EdgeKind::Calls))
        .collect();

    symbols.push(build_entrypoint("y.Entry", "GET /orders"));
    symbols.push(build_symbol("z.Change", "old"));
    symbols.push(build_symbol("z.Unreached", "old"));
    edges.push(build_edge("y.Entry", "z.Change", EdgeKind::Calls));

    let base = build_snapshot(symbols.clone(), edges.clone());
    let changed_count = 2;

    for symbol in symbols.iter_mut().rev().take(changed_count) {
        *symbol = replace_body_hash(symbol, "new");
    }

    let report = trace_impact(&base, &build_snapshot(symbols, edges));
    let traced_symbols = report.traced_symbols();

    assert!(report.graph.truncated);
    assert!(traced_symbols.contains("y.Entry"));
    assert!(traced_symbols.contains("z.Change"));
    assert!(traced_symbols.contains("z.Unreached"));
}

#[test]
fn serialized_changes_leave_out_their_graph_nodes() {
    let symbols = vec![
        build_entrypoint("Controller.Put", "PUT /orders"),
        build_symbol("Service.Update", "old"),
    ];
    let edges = vec![build_edge(
        "Controller.Put",
        "Service.Update",
        EdgeKind::Calls,
    )];
    let base = build_snapshot(symbols.clone(), edges.clone());
    let mut head_symbols = symbols;

    head_symbols[1] = replace_body_hash(&head_symbols[1], "new");

    let report = trace_impact(&base, &build_snapshot(head_symbols, edges));
    let impact_json = serde_json::to_value(&report).unwrap();

    assert_eq!(report.graph.nodes.len(), 2);
    assert!(impact_json["changes"][0].get("nodes").is_none());
    assert_eq!(impact_json["changes"][0]["id"], "Service.Update");
}
