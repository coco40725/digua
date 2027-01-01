//! 功能：入口清單和路線
//! 規則：SQL 由外面傳進共用類別時，只有經過傳 SQL 的那個類別，才算碰到那張表

use digua_core::schema::{
    DbAccess, EdgeKind, EntrypointKind, Snapshot, SourceLocation, TypeDeclaration,
    TypeDeclarationKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::fixtures::system_map_edges::{KNOWN_DB_SET, build_shop};
use crate::support::{build_db_access, build_edge, build_symbol, build_typed_entrypoint};

const BOTH_JOB: &str = "cs:Shop.Api:M:Shop.Api.Codes.BothJob.Run";

/// 兩個排程共用同一個查詢類別，機台的排程只列 Machine，厚度的排程只列 Thickness，兩邊都用的排程才列兩張
#[test]
fn sql_passed_into_a_shared_class_is_reached_only_through_the_class_that_passed_it() {
    let snapshot = build_code_list_shop();

    assert_eq!(
        list_route_labels(&snapshot, "MachineJob.Run"),
        ["Machine".to_owned()]
    );
    assert_eq!(
        list_route_labels(&snapshot, "ThicknessJob.Run"),
        ["Thickness".to_owned()]
    );
    assert_eq!(
        list_route_labels(&snapshot, "BothJob.Run"),
        ["Machine".to_owned(), "Thickness".to_owned()]
    );
}

fn build_code_list_shop() -> Snapshot {
    const LIST: &str = "cs:Shop.Api:M:Shop.Api.Codes.CodeList.Load";
    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.edges.clear();
    snapshot.db_access.clear();
    snapshot.symbols.push(build_symbol(LIST, "same"));

    for name in ["Machine", "Thickness"] {
        let job = format!("cs:Shop.Api:M:Shop.Api.Codes.{name}Job.Run");
        let holder = format!("cs:Shop.Api:M:Shop.Api.Codes.{name}Codes.Load");

        snapshot.symbols.extend([
            build_typed_entrypoint(&job, &format!("{name}Job.Run"), EntrypointKind::Job),
            build_symbol(&holder, "same"),
        ]);
        snapshot.edges.extend([
            build_edge(&job, &holder, EdgeKind::Calls),
            build_edge(BOTH_JOB, &holder, EdgeKind::Calls),
            build_edge(&holder, LIST, EdgeKind::Calls),
        ]);
        snapshot.type_declarations.push(build_holder_type(name));
        snapshot.db_access.push(DbAccess {
            held_by: vec![format!("cs:Shop.Api:T:Shop.Api.Codes.{name}Codes")],
            ..build_db_access(LIST, &format!("SELECT code FROM {name}"))
        });
    }

    snapshot.symbols.push(build_typed_entrypoint(
        BOTH_JOB,
        "BothJob.Run",
        EntrypointKind::Job,
    ));

    snapshot
}

fn build_holder_type(name: &str) -> TypeDeclaration {
    TypeDeclaration {
        id: format!("cs:Shop.Api:T:Shop.Api.Codes.{name}Codes"),
        kind: TypeDeclarationKind::Class,
        name: format!("{name}Codes"),
        location: SourceLocation {
            path: format!("Shop.Api/Codes/{name}Codes.cs"),
            start_line: 1,
            end_line: 9,
        },
    }
}

fn list_route_labels(snapshot: &Snapshot, entry_label: &str) -> Vec<String> {
    let report = trace_impact(snapshot, snapshot);
    let view = build_view_data(&report, (snapshot, snapshot), ReportExtensions::default());

    view.architecture
        .iter()
        .flat_map(|architecture| &architecture.catalog)
        .filter(|entry| entry.label == entry_label)
        .flat_map(|entry| &entry.routes)
        .map(|route| route.label.clone())
        .collect()
}
