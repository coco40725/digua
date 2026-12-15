mod support;

use digua_core::query::{DependencyLookup, find_dependency_level};
use digua_core::schema::{Edge, EdgeKind, Evidence, ProjectEntry, ProjectStatus, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{BreakEdge, CycleBreak, ReferenceSite, SystemUseKind};
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};
use support::{build_edge, build_snapshot, build_symbol};

const SERVICE_LOAD: &str = "cs:Ims.Service:M:Ims.Service.Orders.OrderService.Load";
const SERVICE_PRICE: &str = "cs:Ims.Service:M:Ims.Service.Pricing.PriceService.Compute";
const CORE_FIND: &str = "cs:Ims.Core:M:Ims.Core.Orders.IOrderStore.Find";
const CORE_RULE: &str = "cs:Ims.Core:M:Ims.Core.Rules.OrderRule.Check";
const PROJECTS: [&str; 2] = ["Ims.Service", "Ims.Core"];
const RULE_PATH: &str = "Ims.Core/Rules/OrderRule.cs";

fn build_located_edge(from: &str, to: &str, kind: EdgeKind, line: u32) -> Edge {
    Edge {
        evidence: Some(Evidence {
            path: RULE_PATH.to_owned(),
            line,
            touch_lines: Vec::new(),
        }),
        ..build_edge(from, to, kind)
    }
}

fn build_backend(symbol_ids: &[&str], edges: Vec<Edge>) -> Snapshot {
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

fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());

    build_view_data(&report, (snapshot, snapshot), extensions)
}

fn list_root_breaks(view: &ViewData) -> Vec<CycleBreak> {
    view.architecture
        .as_ref()
        .and_then(|architecture| architecture.dependencies.find_level(None))
        .map_or_else(Vec::new, |root| root.cycle_breaks.clone())
}

fn build_lopsided_cycle() -> Snapshot {
    build_backend(
        &[SERVICE_LOAD, SERVICE_PRICE, CORE_FIND, CORE_RULE],
        vec![
            build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls),
            build_edge(SERVICE_PRICE, CORE_RULE, EdgeKind::Calls),
            build_located_edge(CORE_RULE, SERVICE_PRICE, EdgeKind::Calls, 12),
        ],
    )
}

#[test]
fn cycle_break_is_the_single_reference_going_against_the_rest_with_its_line() {
    let view = build_view(&build_lopsided_cycle());
    let cycle_breaks = list_root_breaks(&view);

    assert_eq!(
        cycle_breaks,
        [CycleBreak {
            references: 1,
            exact: true,
            edges: vec![BreakEdge {
                from: "backend:Ims.Core".to_owned(),
                to: "backend:Ims.Service".to_owned(),
                count: 1,
                sites: vec![ReferenceSite {
                    path: RULE_PATH.to_owned(),
                    line: 12,
                    kind: SystemUseKind::Calls,
                    from: CORE_RULE.to_owned(),
                    to: SERVICE_PRICE.to_owned(),
                }],
            }],
        }]
    );
}

#[test]
fn implementation_site_points_from_the_implementing_member() {
    let snapshot = build_backend(
        &[SERVICE_LOAD, SERVICE_PRICE, CORE_FIND, CORE_RULE],
        vec![
            build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls),
            build_edge(SERVICE_PRICE, CORE_RULE, EdgeKind::Calls),
            build_located_edge(SERVICE_LOAD, CORE_RULE, EdgeKind::Implements, 7),
        ],
    );
    let view = build_view(&snapshot);
    let cycle_breaks = list_root_breaks(&view);
    let break_edge = &cycle_breaks[0].edges[0];

    assert_eq!(
        (break_edge.from.as_str(), break_edge.to.as_str()),
        ("backend:Ims.Core", "backend:Ims.Service")
    );
    assert_eq!(
        (
            break_edge.sites[0].from.as_str(),
            break_edge.sites[0].to.as_str()
        ),
        (CORE_RULE, SERVICE_LOAD)
    );
}

#[test]
fn sites_are_sorted_by_line_and_capped() {
    let core_callers = list_methods("Ims.Core:M:Ims.Core.Rules.OrderRule.Check");
    let service_callers = list_methods("Ims.Service:M:Ims.Service.Pricing.PriceService.Compute");
    let mut symbol_ids: Vec<&str> = core_callers
        .iter()
        .chain(&service_callers)
        .map(String::as_str)
        .collect();
    let mut edges: Vec<Edge> = core_callers
        .iter()
        .zip((1..=12).rev())
        .map(|(caller, line)| build_located_edge(caller, SERVICE_PRICE, EdgeKind::Calls, line))
        .collect();

    symbol_ids.extend([SERVICE_PRICE, CORE_FIND]);
    edges.extend(
        service_callers
            .iter()
            .map(|caller| build_edge(caller, CORE_FIND, EdgeKind::Calls)),
    );
    edges.push(build_edge(SERVICE_PRICE, CORE_FIND, EdgeKind::References));

    let view = build_view(&build_backend(&symbol_ids, edges));
    let cycle_breaks = list_root_breaks(&view);
    let break_edge = &cycle_breaks[0].edges[0];
    let lines: Vec<u32> = break_edge.sites.iter().map(|site| site.line).collect();

    assert_eq!(break_edge.count, 12);
    assert_eq!(lines, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
}

fn list_methods(prefix: &str) -> Vec<String> {
    (0..12).map(|index| format!("cs:{prefix}{index}")).collect()
}

#[test]
fn level_without_cycles_has_no_cycle_breaks() {
    let snapshot = build_backend(
        &[SERVICE_LOAD, CORE_FIND],
        vec![build_edge(SERVICE_LOAD, CORE_FIND, EdgeKind::Calls)],
    );

    let view = build_view(&snapshot);

    assert_eq!(list_root_breaks(&view), []);
}

#[test]
fn dependency_query_answers_the_cycle_breaks_of_the_level() {
    let view = build_view(&build_lopsided_cycle());
    let DependencyLookup::Found(answer) = find_dependency_level(&view, None) else {
        panic!("top level not found");
    };

    assert_eq!(answer.cycle_breaks, list_root_breaks(&view));
    assert_eq!(answer.cycle_breaks[0].references, 1);
}
