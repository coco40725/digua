use digua_core::schema::{Edge, EdgeKind, Evidence, ProjectEntry, ProjectStatus, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::CycleBreak;
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};

use crate::support::{build_edge, build_snapshot, build_symbol};

pub const SERVICE_LOAD: &str = "cs:Ims.Service:M:Ims.Service.Orders.OrderService.Load";

pub const SERVICE_PRICE: &str = "cs:Ims.Service:M:Ims.Service.Pricing.PriceService.Compute";

pub const CORE_FIND: &str = "cs:Ims.Core:M:Ims.Core.Orders.IOrderStore.Find";

pub const CORE_RULE: &str = "cs:Ims.Core:M:Ims.Core.Rules.OrderRule.Check";

pub const PROJECTS: [&str; 2] = ["Ims.Service", "Ims.Core"];

pub const RULE_PATH: &str = "Ims.Core/Rules/OrderRule.cs";

pub fn build_located_edge(from: &str, to: &str, kind: EdgeKind, line: u32) -> Edge {
    Edge {
        evidence: Some(Evidence {
            path: RULE_PATH.to_owned(),
            line,
            touch_lines: Vec::new(),
        }),
        ..build_edge(from, to, kind)
    }
}

pub fn build_backend(symbol_ids: &[&str], edges: Vec<Edge>) -> Snapshot {
    let symbols = symbol_ids
        .iter()
        .map(|id| build_symbol(id, "same"))
        .collect();
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = PROJECTS
        .iter()
        .map(|name| ProjectEntry {
            path: format!("{name}/{name}.csproj"),
            assembly: Some((*name).to_owned()),
            status: ProjectStatus::Analyzed,
            reason: None,
            references: Vec::new(),
        })
        .collect();

    snapshot
}

pub fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());

    build_view_data(&report, (snapshot, snapshot), extensions)
}

pub fn list_root_breaks(view: &ViewData) -> Vec<CycleBreak> {
    view.architecture
        .as_ref()
        .and_then(|architecture| architecture.dependencies.find_level(None))
        .map_or_else(Vec::new, |root| root.cycle_breaks.clone())
}

pub fn build_lopsided_cycle() -> Snapshot {
    build_backend(
        &[SERVICE_LOAD, SERVICE_PRICE, CORE_FIND, CORE_RULE],
        vec![
            build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls),
            build_edge(SERVICE_PRICE, CORE_RULE, EdgeKind::Calls),
            build_located_edge(CORE_RULE, SERVICE_PRICE, EdgeKind::Calls, 12),
        ],
    )
}
