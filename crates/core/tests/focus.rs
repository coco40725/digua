mod support;

use std::collections::BTreeSet;

use digua_core::query::{
    Focus, FocusPick, FocusRequest, FocusRole, UnresolvedReason, UnresolvedTarget, build_focus,
    build_view_graph_index,
};
use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::{trace_impact, trace_symbol_reach};
use digua_core::view::feature::{FEATURE_NODE_LIMIT, walk_feature_subgraph};
use digua_core::view::{ReportExtensions, ViewData, build_view_data};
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
const SERVICE_CARD: &str = "cs:Shop.ReportService";
const ORDER_CARD: &str = "cs:Shop.OrderController";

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

fn to_targets(targets: &[&str]) -> Vec<String> {
    targets.iter().map(|target| (*target).to_owned()).collect()
}

fn build_seed_focus(view: &ViewData, seeds: &[&str]) -> Focus {
    let request = FocusRequest {
        seeds: to_targets(seeds),
        ..FocusRequest::default()
    };

    build_focus(view, "reporting", request, "2026-12-10T10:00:00Z")
}

fn list_members(focus: &Focus) -> BTreeSet<&str> {
    focus.members.iter().map(String::as_str).collect()
}

#[test]
fn service_seed_expands_down_to_its_table_and_up_to_the_page_api_and_job() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &[SERVICE]);
    let members = list_members(&focus);

    for expected in [
        SERVICE,
        REPOSITORY,
        FORMATTER,
        REPORT_TABLE,
        RESOLVER,
        NIGHTLY_JOB,
    ] {
        assert!(members.contains(expected), "{expected}");
    }

    assert!(!members.contains(ORDER_REPOSITORY));
    assert!(!members.contains(ORDER_API));
}

#[test]
fn walk_up_reaches_pages_only_through_frontend_requests_past_an_api() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &[SERVICE]);
    let members = list_members(&focus);

    assert!(members.contains(REPORT_QUERY));
    assert!(members.contains(REPORT_PAGE));
    assert!(members.contains(PAGE_ROUTE));
    assert!(!members.contains(ADMIN_TOOL));
    assert!(!members.contains(SCHEDULER));
}

#[test]
fn an_entrypoint_seed_is_walked_past_like_trace_walks_its_origin() {
    let view = build_source_view(&build_reporting_snapshot());

    assert!(list_members(&build_seed_focus(&view, &[NIGHTLY_JOB])).contains(SCHEDULER));
}

#[test]
fn table_seed_walks_up_through_the_code_that_reads_it() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &[REPORT_TABLE]);

    assert!(list_members(&focus).contains(PAGE_ROUTE));
    assert_eq!(focus.unreached, Vec::<String>::new());
}

#[test]
fn seed_without_an_entrypoint_above_is_reported_as_unreached() {
    let mut snapshot = build_reporting_snapshot();

    snapshot
        .symbols
        .push(build_symbol("cs:Api:M:Shop.Orphan.Run", "orphan"));

    let view = build_source_view(&snapshot);
    let focus = build_seed_focus(&view, &["cs:Api:M:Shop.Orphan.Run", SERVICE]);

    assert_eq!(focus.unreached, ["cs:Api:M:Shop.Orphan.Run"]);
}

#[test]
fn entrypoints_above_a_symbol_seed_match_what_digua_query_impact_answers() {
    let view = build_source_view(&build_reporting_snapshot());
    let graph = build_view_graph_index(&view);

    for seed in [SERVICE, REPOSITORY, FORMATTER, ORDER_REPOSITORY] {
        let traced: BTreeSet<String> = trace_symbol_reach(seed, &graph)
            .entrypoints
            .into_iter()
            .map(|path| path.id)
            .collect();
        let walked: BTreeSet<String> = walk_feature_subgraph(&view, &[seed.to_owned()], None)
            .entrypoints
            .into_iter()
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
    let view = build_source_view(&build_long_chain(FEATURE_NODE_LIMIT + 5));
    let focus = build_seed_focus(&view, &[SERVICE]);
    let last_kept = format!("cs:Api:M:Shop.Chain.Step{}", FEATURE_NODE_LIMIT - 1);

    assert_eq!(focus.members.len(), FEATURE_NODE_LIMIT + 1);
    assert!(focus.truncated);
    assert_eq!(focus.cut_at, [last_kept]);
}

#[test]
fn walk_within_the_node_limit_is_not_truncated() {
    let view = build_source_view(&build_long_chain(FEATURE_NODE_LIMIT));
    let focus = build_seed_focus(&view, &[SERVICE]);

    assert_eq!(focus.members.len(), FEATURE_NODE_LIMIT + 1);
    assert!(!focus.truncated);
}

#[test]
fn depth_limits_how_many_hops_a_seed_walks() {
    let view = build_source_view(&build_long_chain(5));
    let request = FocusRequest {
        seeds: to_targets(&[SERVICE]),
        depth: Some(2),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "chain", request, "2026-12-10T10:00:00Z");

    assert_eq!(
        list_members(&focus),
        BTreeSet::from([
            SERVICE,
            "cs:Api:M:Shop.Chain.Step0",
            "cs:Api:M:Shop.Chain.Step1",
        ])
    );
    assert!(!focus.truncated);
}

#[test]
fn shown_card_is_listed_without_expanding_its_members() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        show: to_targets(&["card:cs:Shop.OrderController"]),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "orders", request, "2026-12-10T10:00:00Z");

    assert_eq!(focus.cards, [ORDER_CARD]);
    assert_eq!(focus.members, Vec::<String>::new());
    assert_eq!(focus.selected, Vec::<FocusPick>::new());
}

#[test]
fn seeds_are_selected_when_nothing_else_is() {
    let view = build_source_view(&build_reporting_snapshot());
    let focus = build_seed_focus(&view, &["card:cs:Shop.ReportService", REPORT_TABLE]);

    assert_eq!(
        focus.selected,
        [
            FocusPick {
                card: SERVICE_CARD.to_owned(),
                member: None,
            },
            FocusPick {
                card: REPORT_TABLE.to_owned(),
                member: Some(REPORT_TABLE.to_owned()),
            },
        ]
    );
}

#[test]
fn explicit_selection_replaces_the_seeds_and_brings_its_card() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&[REPORT_TABLE]),
        select: to_targets(&[ORDER_API]),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "reporting", request, "2026-12-10T10:00:00Z");

    assert_eq!(
        focus.selected,
        [FocusPick {
            card: ORDER_CARD.to_owned(),
            member: Some(ORDER_API.to_owned()),
        }]
    );
    assert!(focus.cards.contains(&ORDER_CARD.to_owned()));
}

#[test]
fn expanded_member_is_listed_with_its_card() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        expand: to_targets(&[ORDER_REPOSITORY]),
        ..FocusRequest::default()
    };
    let focus = build_focus(&view, "orders", request, "2026-12-10T10:00:00Z");

    assert_eq!(focus.members, [ORDER_REPOSITORY]);
    assert_eq!(focus.cards, ["cs:Shop.OrderRepository"]);
}

#[test]
fn targets_that_resolve_to_nothing_or_to_several_symbols_are_reported_by_role() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&["Gone.Method", SERVICE]),
        show: to_targets(&["card:cs:Shop.Gone"]),
        expand: to_targets(&["Load"]),
        select: Vec::new(),
        depth: None,
    };
    let focus = build_focus(&view, "reporting", request, "2026-12-10T10:00:00Z");
    let unresolved_target = |target: &str, role, reason| UnresolvedTarget {
        target: target.to_owned(),
        role,
        reason,
    };

    assert_eq!(
        focus.unresolved,
        [
            unresolved_target("Gone.Method", FocusRole::Seed, UnresolvedReason::Missing),
            unresolved_target(
                "card:cs:Shop.Gone",
                FocusRole::Show,
                UnresolvedReason::Missing
            ),
            unresolved_target("Load", FocusRole::Expand, UnresolvedReason::Ambiguous),
        ]
    );
    assert!(list_members(&focus).contains(REPORT_TABLE));
}

#[test]
fn recomputing_a_saved_focus_on_a_new_head_reports_what_no_longer_resolves() {
    let first = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&[FORMATTER, SERVICE]),
        show: to_targets(&["card:cs:Shop.OrderController"]),
        ..FocusRequest::default()
    };
    let saved = build_focus(&first, "reporting", request, "2026-12-10T10:00:00Z");
    let mut next = build_reporting_snapshot();

    let is_kept = |id: &str| id != FORMATTER && id != ORDER_API;

    next.symbols.retain(|symbol| is_kept(&symbol.id));
    next.edges
        .retain(|edge| is_kept(&edge.from) && is_kept(&edge.to));

    let recomputed = build_focus(
        &build_source_view(&next),
        &saved.name,
        saved.request.clone(),
        "2026-12-11T10:00:00Z",
    );
    let unresolved_targets: Vec<&str> = recomputed
        .unresolved
        .iter()
        .map(|unresolved| unresolved.target.as_str())
        .collect();

    assert_eq!(
        unresolved_targets,
        [FORMATTER, "card:cs:Shop.OrderController"]
    );
    assert!(list_members(&recomputed).contains(REPORT_TABLE));
    assert!(!list_members(&recomputed).contains(FORMATTER));
    assert_eq!(recomputed.request, saved.request);
}

#[test]
fn every_id_a_focus_references_exists_in_the_view_data() {
    let view = build_source_view(&build_reporting_snapshot());
    let request = FocusRequest {
        seeds: to_targets(&[SERVICE, "card:cs:Shop.ReportResolver"]),
        show: to_targets(&["card:cs:Shop.OrderController", "/reports"]),
        expand: to_targets(&[ORDER_REPOSITORY]),
        select: to_targets(&[REPORT_TABLE, "card:cs:Shop.AdminTool"]),
        depth: None,
    };
    let focus = build_focus(&view, "reporting", request, "2026-12-10T10:00:00Z");
    let card_keys: BTreeSet<&str> = view.cards.iter().map(|card| card.key.as_str()).collect();
    let cards_by_node: std::collections::BTreeMap<&str, &str> = view
        .nodes
        .iter()
        .map(|node| (node.id.as_str(), node.card.as_str()))
        .collect();
    let focus_cards: BTreeSet<&str> = focus.cards.iter().map(String::as_str).collect();
    let node_ids = focus
        .members
        .iter()
        .chain(
            focus
                .selected
                .iter()
                .filter_map(|pick| pick.member.as_ref()),
        )
        .chain(&focus.unreached)
        .chain(&focus.cut_at);

    assert_eq!(focus.unresolved, Vec::<UnresolvedTarget>::new());
    assert!(
        focus
            .cards
            .iter()
            .all(|card| card_keys.contains(card.as_str()))
    );
    assert!(
        node_ids
            .into_iter()
            .all(|id| cards_by_node.contains_key(id.as_str()))
    );
    assert!(
        focus
            .members
            .iter()
            .all(|member| focus_cards.contains(cards_by_node[member.as_str()]))
    );
    assert!(
        focus
            .selected
            .iter()
            .all(|pick| focus_cards.contains(pick.card.as_str()))
    );
}

#[test]
fn every_id_the_demo_focus_references_exists_in_the_demo_view_data() {
    let view: ViewData =
        serde_json::from_str(include_str!("../../../viewer/demo/report.json")).unwrap();
    let focus: Focus =
        serde_json::from_str(include_str!("../../../viewer/demo/focus.json")).unwrap();
    let card_keys: BTreeSet<&str> = view.cards.iter().map(|card| card.key.as_str()).collect();
    let node_ids: BTreeSet<&str> = view.nodes.iter().map(|node| node.id.as_str()).collect();
    let picked_members = focus
        .selected
        .iter()
        .filter_map(|pick| pick.member.as_ref());
    let picked_cards = focus.selected.iter().map(|pick| &pick.card);

    assert!(
        focus
            .cards
            .iter()
            .chain(picked_cards)
            .all(|card| card_keys.contains(card.as_str()))
    );
    assert!(
        focus
            .members
            .iter()
            .chain(picked_members)
            .all(|id| node_ids.contains(id.as_str()))
    );
}
