mod support;

use std::collections::BTreeSet;

use digua_core::query::build_view_graph_index;
use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::{trace_impact, trace_symbol_reach};
use digua_core::view::feature::{
    FEATURE_NODE_LIMIT, FeatureDirection, FeatureRequest, FeatureSeed, FeatureView,
    build_feature_view,
};
use digua_core::view::{ReportExtensions, ViewData, ViewKind, build_view_data};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const PAGE_ROUTE: &str = "ts:web/src/App.tsx:route:/reports";
const REPORT_PAGE: &str = "ts:web/src/ReportPage.tsx:ReportPage";
const REPORT_QUERY: &str = "ts:web/src/api.ts:REPORT_QUERY";
const RESOLVER: &str = "cs:Api:M:Shop.ReportResolver.Reports";
const ADMIN_TOOL: &str = "cs:Api:M:Shop.AdminTool.Rebuild";
const NIGHTLY_JOB: &str = "cs:Api:M:Shop.NightlyJob.Run";
const SCHEDULER: &str = "cs:Api:M:Shop.Scheduler.Register";
const SERVICE: &str = "cs:Api:M:Shop.ReportService.Load";
const REPOSITORY: &str = "cs:Api:M:Shop.ReportRepository.Load";
const FORMATTER: &str = "cs:Api:M:Shop.ReportFormatter.Format";
const ORDER_API: &str = "cs:Api:M:Shop.OrderController.List";
const ORDER_REPOSITORY: &str = "cs:Api:M:Shop.OrderRepository.Load";
const REPORT_TABLE: &str = "table:reports";

fn build_reporting_snapshot() -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint(PAGE_ROUTE, "/reports", EntrypointKind::Page),
        build_symbol(REPORT_PAGE, "page"),
        build_symbol(REPORT_QUERY, "query"),
        build_typed_entrypoint(RESOLVER, "Query.reports", EntrypointKind::Graphql),
        build_symbol(ADMIN_TOOL, "admin"),
        build_typed_entrypoint(NIGHTLY_JOB, "nightly", EntrypointKind::Job),
        build_symbol(SCHEDULER, "scheduler"),
        build_symbol(SERVICE, "service"),
        build_symbol(REPOSITORY, "repository"),
        build_symbol(FORMATTER, "formatter"),
        build_typed_entrypoint(ORDER_API, "GET /orders", EntrypointKind::Http),
        build_symbol(ORDER_REPOSITORY, "orders"),
    ];
    let edges = vec![
        build_edge(PAGE_ROUTE, REPORT_PAGE, EdgeKind::Renders),
        build_edge(REPORT_PAGE, REPORT_QUERY, EdgeKind::Calls),
        build_edge(REPORT_QUERY, RESOLVER, EdgeKind::Requests),
        build_edge(ADMIN_TOOL, RESOLVER, EdgeKind::Calls),
        build_edge(RESOLVER, SERVICE, EdgeKind::Calls),
        build_edge(SCHEDULER, NIGHTLY_JOB, EdgeKind::Calls),
        build_edge(NIGHTLY_JOB, SERVICE, EdgeKind::Calls),
        build_edge(SERVICE, REPOSITORY, EdgeKind::Calls),
        build_edge(SERVICE, FORMATTER, EdgeKind::Calls),
        build_edge(ORDER_API, ORDER_REPOSITORY, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![
        build_db_access(REPOSITORY, "SELECT id FROM reports"),
        build_db_access(ORDER_REPOSITORY, "SELECT id FROM orders"),
    ];

    snapshot
}

fn build_source_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);

    build_view_data(&report, (snapshot, snapshot), ReportExtensions::default())
}

fn build_feature(source: &ViewData, seed_nodes: &[&str]) -> ViewData {
    let seeds = seed_nodes
        .iter()
        .map(|node| FeatureSeed {
            target: (*node).to_owned(),
            nodes: vec![(*node).to_owned()],
        })
        .collect();
    let request = FeatureRequest {
        name: "reporting".to_owned(),
        created_at: "2026-12-10T10:00:00Z".to_owned(),
        seeds,
    };

    build_feature_view(source, request)
}

fn read_feature(view: &ViewData) -> Option<&FeatureView> {
    view.feature.as_ref()
}

fn list_node_ids(view: &ViewData) -> BTreeSet<&str> {
    view.nodes.iter().map(|node| node.id.as_str()).collect()
}

#[test]
fn service_seed_reaches_down_to_its_table_and_up_to_the_page_api_and_job() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &[SERVICE]);
    let feature = read_feature(&view).unwrap();

    assert_eq!(view.kind, ViewKind::Feature);
    assert_eq!(feature.entrypoints, [NIGHTLY_JOB, RESOLVER, PAGE_ROUTE]);
    assert_eq!(feature.resources, [REPORT_TABLE]);
    assert!(list_node_ids(&view).contains(FORMATTER));
    assert!(!list_node_ids(&view).contains(ORDER_REPOSITORY));
}

#[test]
fn walk_up_stops_at_entrypoints_and_only_follows_frontend_requests_past_an_api() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &[SERVICE]);
    let node_ids = list_node_ids(&view);

    assert!(node_ids.contains(REPORT_QUERY));
    assert!(!node_ids.contains(ADMIN_TOOL));
    assert!(!node_ids.contains(SCHEDULER));
}

#[test]
fn an_entrypoint_seed_is_walked_past_like_trace_walks_its_origin() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &[NIGHTLY_JOB]);

    assert!(list_node_ids(&view).contains(SCHEDULER));
}

#[test]
fn seeds_are_listed_and_sit_at_distance_zero_in_both_directions() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &[SERVICE]);
    let feature = read_feature(&view).unwrap();
    let seed_member = feature
        .members
        .iter()
        .find(|member| member.node == SERVICE)
        .unwrap();
    let table_member = feature
        .members
        .iter()
        .find(|member| member.node == REPORT_TABLE)
        .unwrap();

    assert_eq!(feature.seeds[0].nodes, [SERVICE]);
    assert_eq!((seed_member.up, seed_member.down), (Some(0), Some(0)));
    assert_eq!((table_member.up, table_member.down), (None, Some(2)));
    assert_eq!(table_member.seeds, [SERVICE]);
}

#[test]
fn paths_run_top_down_from_entrypoint_to_seed_and_from_seed_to_table() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &[SERVICE]);
    let feature = read_feature(&view).unwrap();
    let page_path = feature
        .paths
        .iter()
        .find(|path| path.end == PAGE_ROUTE)
        .unwrap();
    let table_path = feature
        .paths
        .iter()
        .find(|path| path.end == REPORT_TABLE)
        .unwrap();

    assert_eq!(page_path.direction, FeatureDirection::Up);
    assert_eq!(
        page_path.nodes,
        [PAGE_ROUTE, REPORT_PAGE, REPORT_QUERY, RESOLVER, SERVICE]
    );
    assert_eq!(table_path.direction, FeatureDirection::Down);
    assert_eq!(table_path.nodes, [SERVICE, REPOSITORY, REPORT_TABLE]);
    assert_eq!(table_path.edges.len(), 2);
}

#[test]
fn table_seed_walks_up_through_the_code_that_reads_it() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &[REPORT_TABLE]);
    let feature = read_feature(&view).unwrap();

    assert_eq!(feature.entrypoints, [NIGHTLY_JOB, RESOLVER, PAGE_ROUTE]);
    assert_eq!(view.coverage.unreached, Vec::<String>::new());
}

#[test]
fn seed_without_an_entrypoint_above_is_reported_as_unreached() {
    let mut snapshot = build_reporting_snapshot();

    snapshot
        .symbols
        .push(build_symbol("cs:Api:M:Shop.Orphan.Run", "orphan"));

    let source = build_source_view(&snapshot);
    let view = build_feature(&source, &["cs:Api:M:Shop.Orphan.Run", SERVICE]);

    assert_eq!(view.coverage.unreached, ["cs:Api:M:Shop.Orphan.Run"]);
}

#[test]
fn entrypoints_above_a_symbol_seed_match_what_digua_query_impact_answers() {
    let source = build_source_view(&build_reporting_snapshot());
    let graph = build_view_graph_index(&source);

    for seed in [SERVICE, REPOSITORY, FORMATTER, ORDER_REPOSITORY] {
        let view = build_feature(&source, &[seed]);
        let traced: BTreeSet<String> = trace_symbol_reach(seed, &graph)
            .entrypoints
            .into_iter()
            .map(|path| path.id)
            .collect();
        let walked: BTreeSet<String> = read_feature(&view)
            .unwrap()
            .entrypoints
            .iter()
            .cloned()
            .collect();

        assert_eq!(walked, traced, "{seed}");
    }
}

fn build_long_chain(length: usize) -> Snapshot {
    let chain_ids: Vec<String> = (0..length)
        .map(|index| format!("cs:Api:M:Shop.Chain.Step{index}"))
        .collect();
    let mut symbols = vec![build_typed_entrypoint(
        SERVICE,
        "GET /chain",
        EntrypointKind::Http,
    )];
    let edges = std::iter::once(SERVICE.to_owned())
        .chain(chain_ids.iter().cloned())
        .collect::<Vec<String>>()
        .windows(2)
        .map(|pair| build_edge(&pair[0], &pair[1], EdgeKind::Calls))
        .collect();

    symbols.extend(chain_ids.iter().map(|id| build_symbol(id, "step")));

    build_snapshot(symbols, edges)
}

#[test]
fn walk_over_the_node_limit_stops_and_says_where() {
    let source = build_source_view(&build_long_chain(FEATURE_NODE_LIMIT + 5));
    let view = build_feature(&source, &[SERVICE]);
    let feature_coverage = view.coverage.feature.as_ref().unwrap();
    let last_kept = format!("cs:Api:M:Shop.Chain.Step{}", FEATURE_NODE_LIMIT - 1);

    assert_eq!(view.nodes.len(), FEATURE_NODE_LIMIT + 1);
    assert_eq!(feature_coverage.cut_at, [last_kept]);
}

#[test]
fn walk_within_the_node_limit_reports_no_cut() {
    let source = build_source_view(&build_long_chain(FEATURE_NODE_LIMIT));
    let view = build_feature(&source, &[SERVICE]);

    assert_eq!(view.nodes.len(), FEATURE_NODE_LIMIT + 1);
    assert_eq!(view.coverage.feature.unwrap().cut_at, Vec::<String>::new());
}

fn list_referenced_nodes(feature: &FeatureView) -> Vec<&String> {
    let member_nodes = feature.members.iter().map(|member| &member.node);
    let seed_nodes = feature.seeds.iter().flat_map(|seed| &seed.nodes);
    let path_nodes = feature
        .paths
        .iter()
        .flat_map(|path| path.nodes.iter().chain([&path.seed, &path.end]));

    member_nodes
        .chain(seed_nodes)
        .chain(path_nodes)
        .chain(&feature.entrypoints)
        .chain(&feature.resources)
        .collect()
}

#[test]
fn every_id_a_feature_view_draws_exists_in_it_and_in_the_source_view_data() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &[SERVICE, REPORT_QUERY]);
    let feature = read_feature(&view).unwrap();
    let node_ids = list_node_ids(&view);
    let edge_ids: BTreeSet<&str> = view.edges.iter().map(|edge| edge.id.as_str()).collect();
    let card_keys: BTreeSet<&str> = view.cards.iter().map(|card| card.key.as_str()).collect();

    assert!(
        list_referenced_nodes(feature)
            .iter()
            .all(|id| node_ids.contains(id.as_str()))
    );
    assert!(
        feature
            .paths
            .iter()
            .flat_map(|path| &path.edges)
            .all(|id| edge_ids.contains(id.as_str()))
    );
    assert!(
        view.edges.iter().all(
            |edge| node_ids.contains(edge.from.as_str()) && node_ids.contains(edge.to.as_str())
        )
    );
    assert!(
        view.nodes
            .iter()
            .all(|node| card_keys.contains(node.card.as_str()))
    );
    assert!(view.nodes.iter().all(|node| source.nodes.contains(node)));
    assert!(view.edges.iter().all(|edge| source.edges.contains(edge)));
}

#[test]
fn seed_target_without_a_node_is_kept_in_the_seed_list_but_walks_nothing() {
    let source = build_source_view(&build_reporting_snapshot());
    let view = build_feature(&source, &["cs:Api:M:Shop.Missing"]);

    assert_eq!(
        read_feature(&view).unwrap().seeds[0].target,
        "cs:Api:M:Shop.Missing"
    );
    assert_eq!(view.nodes.len(), 0);
    assert_eq!(read_feature(&view).unwrap().members.len(), 0);
}
