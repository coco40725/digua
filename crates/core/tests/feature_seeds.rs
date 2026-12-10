mod support;

use digua_core::query::{
    NoteTarget, SeedCandidate, TargetLookup, build_view_graph_index, list_seed_candidates,
    list_target_nodes, refresh_feature_view, resolve_note_target,
};
use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::feature::{FeatureSeed, FeatureView};
use digua_core::view::{ReportExtensions, ViewData, build_view_data};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const PAGE_ROUTE: &str = "ts:web/src/App.tsx:route:/reports";
const RESOLVER: &str = "cs:Api:M:Shop.ReportResolver.Reports";
const SERVICE_LOAD: &str = "cs:Api:M:Shop.ReportService.Load";
const SERVICE_SAVE: &str = "cs:Api:M:Shop.ReportService.Save";
const ORDER_API: &str = "cs:Api:M:Shop.OrderController.List";

fn build_reporting_snapshot() -> Snapshot {
    let mut snapshot = build_snapshot(
        vec![
            build_typed_entrypoint(PAGE_ROUTE, "/reports", EntrypointKind::Page),
            build_typed_entrypoint(RESOLVER, "Query.reports", EntrypointKind::Graphql),
            build_symbol(SERVICE_LOAD, "load"),
            build_symbol(SERVICE_SAVE, "save"),
            build_typed_entrypoint(ORDER_API, "GET /orders", EntrypointKind::Http),
        ],
        vec![
            build_edge(PAGE_ROUTE, RESOLVER, EdgeKind::Requests),
            build_edge(RESOLVER, SERVICE_LOAD, EdgeKind::Calls),
        ],
    );

    snapshot.db_access = vec![
        build_db_access(SERVICE_LOAD, "SELECT id FROM report_rows"),
        build_db_access(ORDER_API, "SELECT id FROM orders"),
    ];

    snapshot
}

fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);

    build_view_data(&report, (snapshot, snapshot), ReportExtensions::default())
}

fn list_seeds(candidates: &[SeedCandidate]) -> Vec<&str> {
    candidates
        .iter()
        .map(|candidate| candidate.seed.as_str())
        .collect()
}

#[test]
fn keyword_finds_symbols_routes_tables_and_cards() {
    let view = build_view(&build_reporting_snapshot());
    let found = list_seed_candidates(&view, "REPORT");

    assert!(list_seeds(&found.symbols.candidates).contains(&SERVICE_SAVE));
    assert_eq!(
        list_seeds(&found.entrypoints.candidates),
        ["/reports", "Query.reports"]
    );
    assert_eq!(list_seeds(&found.tables.candidates), ["table:report_rows"]);
    assert!(list_seeds(&found.cards.candidates).contains(&"card:cs:Shop.ReportService"));
    assert_eq!(found.tables.total, 1);
}

#[test]
fn every_candidate_seed_resolves_to_nodes_the_way_feature_seeds_do() {
    let view = build_view(&build_reporting_snapshot());
    let graph = build_view_graph_index(&view);
    let found = list_seed_candidates(&view, "report");
    let all_candidates = found
        .symbols
        .candidates
        .iter()
        .chain(&found.entrypoints.candidates)
        .chain(&found.tables.candidates)
        .chain(&found.cards.candidates);

    for candidate in all_candidates {
        let TargetLookup::Found(target) = resolve_note_target(&graph, &candidate.seed) else {
            panic!("{} does not resolve", candidate.seed);
        };

        assert!(
            !list_target_nodes(&view, &target).is_empty(),
            "{}",
            candidate.seed
        );
    }
}

#[test]
fn more_matches_than_the_limit_keep_the_total() {
    let symbols = (0..25)
        .map(|index| build_symbol(&format!("cs:Api:M:Shop.Report{index}.Run"), "same"))
        .collect();
    let view = build_view(&build_snapshot(symbols, Vec::new()));
    let found = list_seed_candidates(&view, "report");

    assert_eq!(
        (found.symbols.total, found.symbols.candidates.len()),
        (25, 20)
    );
}

#[test]
fn card_target_covers_every_member_and_route_target_its_entrypoints() {
    let view = build_view(&build_reporting_snapshot());
    let card = NoteTarget::Card("cs:Shop.ReportService".to_owned());
    let route = NoteTarget::Route("Query.reports".to_owned());
    let table = NoteTarget::Table("orders".to_owned());

    assert_eq!(
        list_target_nodes(&view, &card),
        [SERVICE_LOAD, SERVICE_SAVE]
    );
    assert_eq!(list_target_nodes(&view, &route), [RESOLVER]);
    assert_eq!(list_target_nodes(&view, &table), ["table:orders"]);
}

fn build_saved_feature(targets: &[&str]) -> FeatureView {
    FeatureView {
        name: "reporting".to_owned(),
        created_at: "2026-12-10T00:00:00Z".to_owned(),
        seeds: targets
            .iter()
            .map(|target| FeatureSeed {
                target: (*target).to_owned(),
                nodes: Vec::new(),
            })
            .collect(),
        members: Vec::new(),
        entrypoints: Vec::new(),
        resources: Vec::new(),
        paths: Vec::new(),
    }
}

#[test]
fn refreshed_view_keeps_seeds_that_no_longer_resolve_and_reports_them() {
    let view = build_view(&build_reporting_snapshot());
    let saved = build_saved_feature(&["ReportService.Load", "Gone.Method", "Service"]);
    let refreshed = refresh_feature_view(&view, &saved, "2026-12-11T00:00:00Z");
    let feature = refreshed.feature.unwrap();

    assert_eq!(
        refreshed.coverage.feature.unwrap().unresolved_seeds,
        ["Gone.Method", "Service"]
    );
    assert_eq!(feature.seeds.len(), 3);
    assert_eq!(feature.seeds[0].nodes, [SERVICE_LOAD]);
    assert_eq!(feature.created_at, "2026-12-11T00:00:00Z");
}
