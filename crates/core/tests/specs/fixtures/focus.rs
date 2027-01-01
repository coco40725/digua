use std::collections::BTreeSet;

use digua_core::query::{Focus, FocusRequest, build_focus};
use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, ViewData, build_view_data};

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
};

pub const PAGE_ROUTE: &str = "ts:web/src/App.tsx:route:/reports";

pub const REPORT_PAGE: &str = "ts:web/src/ReportPage.tsx:ReportPage";

pub const REPORT_QUERY: &str = "ts:web/src/api.ts:REPORT_QUERY";

pub const RESOLVER: &str = "cs:Api:M:Shop.ReportResolver.Reports";

pub const ADMIN_TOOL: &str = "cs:Api:M:Shop.AdminTool.Rebuild";

pub const NIGHTLY_JOB: &str = "cs:Api:M:Shop.NightlyJob.Run";

pub const SCHEDULER: &str = "cs:Api:M:Shop.Scheduler.Register";

pub const SERVICE: &str = "cs:Api:M:Shop.ReportService.Load";

pub const REPOSITORY: &str = "cs:Api:M:Shop.ReportRepository.Load";

pub const FORMATTER: &str = "cs:Api:M:Shop.ReportFormatter.Format";

pub const ORDER_API: &str = "cs:Api:M:Shop.OrderController.List";

pub const ORDER_REPOSITORY: &str = "cs:Api:M:Shop.OrderRepository.Load";

pub const REPORT_TABLE: &str = "table:reports";

pub const ORDER_CARD: &str = "cs:Shop.OrderController";

pub fn build_reporting_snapshot() -> Snapshot {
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

pub fn build_source_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);

    build_view_data(&report, (snapshot, snapshot), ReportExtensions::default())
}

pub fn to_targets(targets: &[&str]) -> Vec<String> {
    targets.iter().map(|target| (*target).to_owned()).collect()
}

pub fn build_seed_focus(view: &ViewData, seeds: &[&str]) -> Focus {
    let request = FocusRequest {
        seeds: to_targets(seeds),
        ..FocusRequest::default()
    };

    build_focus(view, "reporting", request, "2026-12-10T10:00:00Z")
}

pub fn list_members(focus: &Focus) -> BTreeSet<&str> {
    focus.members.iter().map(String::as_str).collect()
}

pub fn build_long_chain(length: usize) -> Snapshot {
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
