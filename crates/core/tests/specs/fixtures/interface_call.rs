use digua_core::schema::{Dispatch, EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::{ImpactReport, trace_impact};
use digua_core::view::{ReportExtensions, ViewData, build_view_data};

use crate::fixtures::dependency_map::{API_GET, CORE_FIND, STORE_FIND, build_backend};
use crate::fixtures::touched_paths::replace_bodies;
use crate::support::{build_edge, build_typed_entrypoint};

/// API 透過 Core 的介面跑 Infrastructure 的實作，這次改了實作的內容。
pub fn trace_changed_implementation() -> (ImpactReport, ViewData) {
    let snapshot = build_interface_call();
    let head = replace_bodies(&snapshot, &[STORE_FIND]);
    let report = trace_impact(&snapshot, &head);
    let view = build_view_data(&report, (&snapshot, &head), ReportExtensions::default());

    (report, view)
}

fn build_interface_call() -> Snapshot {
    let mut snapshot = build_backend(vec![
        build_edge(API_GET, CORE_FIND, EdgeKind::Calls),
        build_edge(CORE_FIND, STORE_FIND, EdgeKind::Implements),
    ]);

    snapshot.symbols.retain(|symbol| symbol.id != API_GET);
    snapshot.symbols.push(build_typed_entrypoint(
        API_GET,
        "GET /orders",
        EntrypointKind::Http,
    ));
    snapshot.dispatches = vec![Dispatch {
        from: API_GET.to_owned(),
        via: CORE_FIND.to_owned(),
        to: STORE_FIND.to_owned(),
        evidence: None,
        registration: None,
    }];

    snapshot
}
