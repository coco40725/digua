use digua_core::schema::{EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, ViewData, build_view_data};

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
};

pub const PAGE_ROUTE: &str = "ts:web/src/App.tsx:route:/reports";

pub const RESOLVER: &str = "cs:Api:M:Shop.ReportResolver.Reports";

pub const SERVICE_LOAD: &str = "cs:Api:M:Shop.ReportService.Load";

pub const SERVICE_SAVE: &str = "cs:Api:M:Shop.ReportService.Save";

pub const ORDER_API: &str = "cs:Api:M:Shop.OrderController.List";

pub fn build_reporting_snapshot() -> Snapshot {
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

pub fn build_view(snapshot: &Snapshot) -> ViewData {
    let report = trace_impact(snapshot, snapshot);

    build_view_data(&report, (snapshot, snapshot), ReportExtensions::default())
}
