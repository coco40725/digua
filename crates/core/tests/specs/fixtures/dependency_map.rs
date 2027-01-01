use digua_core::schema::{
    BoundaryCheck, BoundaryConfig, BoundaryConfigStatus, BoundaryRule, Edge, EdgeKind,
    ExternalCall, ExternalCallKind, NamespaceRule, NamespaceRuleMode, ProjectEntry, ProjectStatus,
    Snapshot, Symbol,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{DependencyEdge, DependencyLevel, DependencyMap};
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};

use crate::support::{build_edge, build_snapshot, build_symbol};

pub const API_GET: &str = "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get";

pub const API_LIST: &str = "cs:Ims.Api:M:Ims.Api.Orders.OrderController.List";

pub const API_STARTUP: &str = "cs:Ims.Api:M:Ims.Api.Startup.Configure";

pub const SERVICE_LOAD: &str = "cs:Ims.Service:M:Ims.Service.Orders.OrderService.Load";

pub const SERVICE_PRICE: &str = "cs:Ims.Service:M:Ims.Service.Pricing.PriceService.Compute";

pub const CORE_FIND: &str = "cs:Ims.Core:M:Ims.Core.Orders.IOrderStore.Find";

pub const CORE_RULE: &str = "cs:Ims.Core:M:Ims.Core.Rules.OrderRule.Check";

pub const STORE_FIND: &str = "cs:Ims.Infrastructure:M:Ims.Infrastructure.Data.OrderStore.Find";

pub const BACKEND_PROJECTS: [&str; 4] =
    ["Ims.Api", "Ims.Service", "Ims.Core", "Ims.Infrastructure"];

pub fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

pub fn build_backend(edges: Vec<Edge>) -> Snapshot {
    let symbols = [
        API_GET,
        API_LIST,
        API_STARTUP,
        SERVICE_LOAD,
        SERVICE_PRICE,
        CORE_FIND,
        CORE_RULE,
        STORE_FIND,
    ]
    .into_iter()
    .map(|id| build_symbol(id, "same"))
    .collect();
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = BACKEND_PROJECTS
        .iter()
        .map(|name| build_project(&format!("{name}/{name}.csproj"), Some(name)))
        .collect();

    snapshot
}

pub fn build_layered_backend() -> Snapshot {
    build_backend(build_layered_edges())
}

pub fn build_layered_edges() -> Vec<Edge> {
    vec![
        build_edge(API_GET, SERVICE_LOAD, EdgeKind::Calls),
        build_edge(API_LIST, SERVICE_LOAD, EdgeKind::Calls),
        build_edge(API_STARTUP, STORE_FIND, EdgeKind::Calls),
        build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls),
        build_edge(SERVICE_LOAD, SERVICE_PRICE, EdgeKind::Calls),
        build_edge(CORE_FIND, STORE_FIND, EdgeKind::Implements),
    ]
}

pub fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());

    build_view_data(&report, (snapshot, snapshot), extensions)
}

pub fn build_map(snapshot: &Snapshot) -> DependencyMap {
    build_view(snapshot)
        .architecture
        .map_or_else(DependencyMap::default, |architecture| {
            architecture.dependencies
        })
}

pub fn find_edge<'level>(
    level: &'level DependencyLevel,
    from: &str,
    to: &str,
) -> Option<&'level DependencyEdge> {
    level
        .edges
        .iter()
        .find(|edge| edge.from == from && edge.to == to)
}

pub fn describe_edges(level: &DependencyLevel) -> Vec<String> {
    level
        .edges
        .iter()
        .map(|edge| format!("{} > {} ({})", edge.from, edge.to, edge.count))
        .collect()
}

pub fn list_ranks(level: &DependencyLevel) -> Vec<(String, usize)> {
    level
        .units
        .iter()
        .map(|unit| (unit.id.clone(), unit.rank))
        .collect()
}

pub fn build_external_call(from: &str, service: &str, kind: ExternalCallKind) -> ExternalCall {
    ExternalCall {
        from: from.to_owned(),
        service: service.to_owned(),
        kind,
        target: "call".to_owned(),
        heuristic: false,
        location: None,
    }
}

pub fn build_frontend(project_paths: &[&str], edges: &[(&str, &str)]) -> Snapshot {
    let symbol_ids: std::collections::BTreeSet<&str> =
        edges.iter().flat_map(|(from, to)| [*from, *to]).collect();
    let symbols = symbol_ids.into_iter().map(build_frontend_symbol).collect();
    let code_edges = edges
        .iter()
        .map(|(from, to)| build_edge(from, to, EdgeKind::Calls))
        .collect();
    let mut snapshot = build_snapshot(symbols, code_edges);

    snapshot.projects = project_paths
        .iter()
        .map(|path| build_project(path, None))
        .collect();

    snapshot
}

pub fn build_frontend_symbol(id: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");
    let file_id = id.rsplit_once(':').map_or(id, |(file_id, _)| file_id);

    file_id
        .trim_start_matches("ts:")
        .clone_into(&mut symbol.location.path);

    symbol
}

pub fn list_root_units(map: &DependencyMap) -> Vec<String> {
    map.units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| format!("{} {:?} {}", unit.id, unit.kind, unit.class_count))
        .collect()
}

pub const BUTTON: &str = "ts:web/src/components/Button.tsx:Button";

pub const TABLE: &str = "ts:web/src/components/Table.tsx:Table";

pub const ORDER: &str = "ts:web/src/model/order.ts:order";

pub const PRICE: &str = "ts:web/src/model/price.ts:price";

pub fn create_rule(name: &str, checks: &[(&str, &str, bool)]) -> BoundaryRule {
    BoundaryRule {
        name: name.to_owned(),
        comment: None,
        checks: checks
            .iter()
            .map(|(from, to, violation)| BoundaryCheck {
                from: (*from).to_owned(),
                to: (*to).to_owned(),
                violation: *violation,
            })
            .collect(),
        namespaces: None,
    }
}

pub fn build_ruled_frontend(rules: Vec<BoundaryRule>) -> Snapshot {
    let mut snapshot = build_frontend(&["web/tsconfig.json"], &[(BUTTON, ORDER), (TABLE, PRICE)]);

    snapshot.boundary_configs = vec![BoundaryConfig {
        tool: "dependency-cruiser".to_owned(),
        path: "web/.dependency-cruiser.cjs".to_owned(),
        status: BoundaryConfigStatus::Read,
        reason: None,
        rules,
        skipped_rules: Vec::new(),
    }];

    snapshot
}

pub fn find_components_to_model(map: &DependencyMap) -> Option<DependencyEdge> {
    let root = map.find_level(None)?;

    find_edge(root, "frontend:components", "frontend:model").cloned()
}

pub fn build_namespace_ruled_backend(
    mode: NamespaceRuleMode,
    from: &[&str],
    to: &[&str],
) -> Snapshot {
    let mut snapshot = build_layered_backend();
    let rule = BoundaryRule {
        name: "OrderRules.Orders_StayApart".to_owned(),
        comment: None,
        checks: Vec::new(),
        namespaces: Some(NamespaceRule {
            mode,
            from: from.iter().map(|name| (*name).to_owned()).collect(),
            to: to.iter().map(|name| (*name).to_owned()).collect(),
        }),
    };

    snapshot.boundary_configs = vec![BoundaryConfig {
        tool: "ArchUnitNET".to_owned(),
        path: "Ims.Tests/OrderRules.cs".to_owned(),
        status: BoundaryConfigStatus::Read,
        reason: None,
        rules: vec![rule],
        skipped_rules: Vec::new(),
    }];

    snapshot
}

pub fn find_service_edge<'map>(map: &'map DependencyMap, to: &str) -> Option<&'map DependencyEdge> {
    let service = map.find_level(Some("backend:Ims.Service"))?;

    find_edge(service, "backend:Ims.Service/Orders", to)
}
