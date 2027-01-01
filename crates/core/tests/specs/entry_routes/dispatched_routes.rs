//! 功能：入口清單和路線
//! 規則：透過介面派工時，路線只走這個入口會執行到的實作，不走同一個介面的其他實作

use digua_core::schema::{Dispatch, EdgeKind, EntrypointKind, Snapshot};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::system_map_edges::{KNOWN_DB_SET, build_shop};
use crate::support::{build_db_access, build_edge, build_symbol, build_typed_entrypoint};

/// 新增資料的入口只走到「新增」的處理類別和 `added_rows`，不會列出「刪除」的 `deleted_rows`
#[test]
fn catalog_routes_follow_the_running_handler_and_skip_its_siblings() {
    let snapshot = build_shared_handler_shop();
    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let routes: Vec<Vec<String>> = view
        .architecture
        .iter()
        .flat_map(|architecture| &architecture.catalog)
        .flat_map(|entry| &entry.routes)
        .flat_map(|route| &route.paths)
        .map(|path| path.hops.iter().map(|hop| hop.target.clone()).collect())
        .collect();

    assert_eq!(
        routes,
        [[
            "class:cs:Shop.Api.Mutation",
            "class:cs:Shop.Api.Orders.AddHandler",
            "class:cs:Shop.Api.Orders.AddHandler",
            "table:added_rows",
        ]]
    );
}

fn build_shared_handler_shop() -> Snapshot {
    const MUTATION: &str = "cs:Shop.Api:M:Shop.Api.Mutation.AddRow";
    const CONTRACT: &str = "cs:Shop.Api:M:Shop.Api.Orders.IHandler.Execute";
    const TEMPLATE: &str = "cs:Shop.Api:M:Shop.Api.Orders.Handler.Handle";
    const ADD_EXECUTE: &str = "cs:Shop.Api:M:Shop.Api.Orders.AddHandler.Execute";
    const ADD_HANDLE: &str = "cs:Shop.Api:M:Shop.Api.Orders.AddHandler.Handle";
    const DELETE_EXECUTE: &str = "cs:Shop.Api:M:Shop.Api.Orders.DeleteHandler.Execute";
    const DELETE_HANDLE: &str = "cs:Shop.Api:M:Shop.Api.Orders.DeleteHandler.Handle";

    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.symbols = [CONTRACT, TEMPLATE, ADD_EXECUTE, ADD_HANDLE]
        .into_iter()
        .chain([DELETE_EXECUTE, DELETE_HANDLE])
        .map(|id| build_symbol(id, "same"))
        .chain([build_typed_entrypoint(
            MUTATION,
            "Mutation.addRow",
            EntrypointKind::Graphql,
        )])
        .collect();
    snapshot.edges = vec![
        build_edge(MUTATION, CONTRACT, EdgeKind::Calls),
        build_edge(CONTRACT, ADD_EXECUTE, EdgeKind::Implements),
        build_edge(CONTRACT, DELETE_EXECUTE, EdgeKind::Implements),
        build_edge(ADD_EXECUTE, TEMPLATE, EdgeKind::Calls),
        build_edge(DELETE_EXECUTE, TEMPLATE, EdgeKind::Calls),
        build_edge(TEMPLATE, ADD_HANDLE, EdgeKind::Overrides),
        build_edge(TEMPLATE, DELETE_HANDLE, EdgeKind::Overrides),
    ];
    snapshot.dispatches = [
        (MUTATION, CONTRACT, ADD_EXECUTE),
        (ADD_EXECUTE, TEMPLATE, ADD_HANDLE),
        (DELETE_EXECUTE, TEMPLATE, DELETE_HANDLE),
    ]
    .map(|(from, via, to)| Dispatch {
        from: from.to_owned(),
        via: via.to_owned(),
        to: to.to_owned(),
        evidence: None,
        registration: None,
    })
    .into();
    snapshot.db_access = vec![
        build_db_access(ADD_HANDLE, "SELECT id FROM added_rows"),
        build_db_access(DELETE_HANDLE, "SELECT id FROM deleted_rows"),
    ];

    snapshot
}
