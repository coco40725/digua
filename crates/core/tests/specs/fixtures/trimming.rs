use digua_core::schema::{EdgeKind, ProjectEntry, ProjectStatus, Snapshot, Symbol, SymbolDoc};
use digua_core::view::ReportInputs;

use crate::support::{build_edge, build_snapshot, build_symbol};

pub const CONTROLLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderController.Update";

pub const SERVICE_UPDATE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.UpdateAsync";

pub const SERVICE_OTHER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Other";

pub const REPORT_BUILD: &str = "cs:Shop.Api:M:Shop.Api.Reports.ReportService.Build";

pub fn build_documented(id: &str, signature: &str) -> Symbol {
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

pub fn build_shop_snapshot(extra_symbols: Vec<Symbol>) -> Snapshot {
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

pub fn build_traced_inputs(traced_symbols: &[&str]) -> ReportInputs {
    ReportInputs {
        traced_symbols: traced_symbols.iter().map(|id| (*id).to_owned()).collect(),
        ..ReportInputs::default()
    }
}
