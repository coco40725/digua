mod support;

use digua_core::schema::{
    Edge, EdgeKind, EntrypointKind, Evidence, OutboundRequest, ProjectEntry, ProjectStatus,
    RequestTarget, Snapshot, SourceLocation, Symbol, TypeDeclaration, TypeDeclarationKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::DependencyMap;
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};
use support::{build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const DESCRIBE: &str = "cs:Ims.Api:M:Ims.Api.GraphQL.OperationLogListener.Describe";
const DISPOSE: &str = "cs:Ims.Api:M:Ims.Api.GraphQL.OperationLogListener.MarkOnDispose.Dispose";
const LISTENER_PATH: &str = "Ims.Api/GraphQL/OperationLogListener.cs";
const API_MAIN: &str = "cs:Ims.Api:M:Program.<Main>$(System.String[])";
const API_GET: &str = "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get";
const TOOL_MAIN: &str = "cs:MesRedo:M:Program.<Main>$(System.String[])";
const TOOL_SAVE: &str = "cs:MesRedo:M:ConsoleSink.Save";
const CHANGED_KEYS: &str = "ts:web/src/mock/memoryFormTypes.ts:MemoryFormDefinition.changedKeys";
const LIST_CHANGED: &str = "ts:web/src/eform/cellEdits.ts:listChangedCellKeys";
const CREATE_BACKEND: &str = "ts:web/src/mock/demoBackend.ts:createDemoBackend";
const READ_VALUE: &str = "ts:web/src/eform/cellEdits.ts:readCellValue";

fn build_located(id: &str, name: &str, path: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");

    name.clone_into(&mut symbol.name);
    path.clone_into(&mut symbol.location.path);

    symbol
}

fn create_declaration(id: &str, path: &str) -> TypeDeclaration {
    TypeDeclaration {
        id: id.to_owned(),
        kind: TypeDeclarationKind::Class,
        name: id.rsplit(['.', ':']).next().unwrap_or(id).to_owned(),
        location: SourceLocation {
            path: path.to_owned(),
            start_line: 1,
            end_line: 40,
        },
    }
}

fn build_project(name: &str) -> ProjectEntry {
    ProjectEntry {
        path: format!("{name}/{name}.csproj"),
        assembly: Some(name.to_owned()),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

fn build_backend(
    symbols: Vec<Symbol>,
    edges: Vec<Edge>,
    declarations: Vec<TypeDeclaration>,
) -> Snapshot {
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = ["Ims.Api", "MesRedo"].map(build_project).to_vec();
    snapshot.type_declarations = declarations;

    snapshot
}

fn build_map(snapshot: &Snapshot) -> DependencyMap {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, ReportInputs::default());
    let view: ViewData = build_view_data(&report, (snapshot, snapshot), extensions);

    view.architecture
        .map_or_else(DependencyMap::default, |architecture| {
            architecture.dependencies
        })
}

fn list_unit_ids(map: &DependencyMap) -> Vec<&str> {
    map.units.iter().map(|unit| unit.id.as_str()).collect()
}

fn count_cycles(map: &DependencyMap) -> usize {
    map.levels.iter().map(|level| level.cycles.len()).sum()
}

#[test]
fn a_nested_type_is_part_of_its_outer_type_and_their_calls_make_no_cycle() {
    let snapshot = build_backend(
        vec![
            build_located(DESCRIBE, "OperationLogListener.Describe", LISTENER_PATH),
            build_located(DISPOSE, "MarkOnDispose.Dispose", LISTENER_PATH),
        ],
        vec![
            build_edge(DESCRIBE, DISPOSE, EdgeKind::Calls),
            build_edge(DISPOSE, DESCRIBE, EdgeKind::Calls),
        ],
        vec![
            create_declaration(
                "cs:Ims.Api:T:Ims.Api.GraphQL.OperationLogListener",
                LISTENER_PATH,
            ),
            create_declaration(
                "cs:Ims.Api:T:Ims.Api.GraphQL.OperationLogListener.MarkOnDispose",
                LISTENER_PATH,
            ),
        ],
    );
    let map = build_map(&snapshot);
    let unit_ids = list_unit_ids(&map);

    assert!(
        unit_ids.contains(&"cs:Ims.Api.GraphQL.OperationLogListener"),
        "{unit_ids:?}"
    );
    assert!(
        !unit_ids.contains(&"cs:Ims.Api.GraphQL.OperationLogListener.MarkOnDispose"),
        "{unit_ids:?}"
    );
    assert_eq!(count_cycles(&map), 0);
}

#[test]
fn types_without_a_namespace_stay_apart_in_each_project() {
    let snapshot = build_backend(
        vec![
            build_located(API_MAIN, "Program.<Main>$", "Ims.Api/Program.cs"),
            build_located(
                API_GET,
                "OrderController.Get",
                "Ims.Api/Orders/OrderController.cs",
            ),
            build_located(TOOL_MAIN, "Program.<Main>$", "MesRedo/Program.cs"),
            build_located(TOOL_SAVE, "ConsoleSink.Save", "MesRedo/Program.cs"),
        ],
        vec![
            build_edge(API_MAIN, API_GET, EdgeKind::Calls),
            build_edge(TOOL_MAIN, TOOL_SAVE, EdgeKind::Calls),
        ],
        vec![
            create_declaration("cs:Ims.Api:T:Program", "Ims.Api/Program.cs"),
            create_declaration("cs:MesRedo:T:Program", "MesRedo/Program.cs"),
            create_declaration("cs:MesRedo:T:ConsoleSink", "MesRedo/Program.cs"),
        ],
    );
    let map = build_map(&snapshot);
    let parents: Vec<(&str, Option<&str>)> = map
        .units
        .iter()
        .filter(|unit| unit.name == "Program")
        .map(|unit| (unit.id.as_str(), unit.parent.as_deref()))
        .collect();
    let root_edges = list_root_edges(&map);

    assert_eq!(
        parents,
        [
            ("cs:Ims.Api.Program", Some("backend:Ims.Api")),
            ("cs:MesRedo.Program", Some("backend:MesRedo")),
        ]
    );
    assert!(
        !root_edges.contains(&"backend:Ims.Api > backend:MesRedo".to_owned()),
        "{root_edges:?}"
    );
}

fn build_frontend_symbol(id: &str) -> Symbol {
    let file_path = id.trim_start_matches("ts:").split(':').next().unwrap_or(id);

    build_located(id, id.rsplit(':').next().unwrap_or(id), file_path)
}

#[test]
fn a_function_plugged_into_an_interface_is_used_by_the_file_that_plugs_it_in() {
    let plugged_in = Edge {
        evidence: Some(Evidence {
            path: "web/src/mock/demoBackend.ts".to_owned(),
            line: 63,
            touch_lines: Vec::new(),
        }),
        ..build_edge(CHANGED_KEYS, LIST_CHANGED, EdgeKind::Implements)
    };
    let symbols = [LIST_CHANGED, CREATE_BACKEND, READ_VALUE]
        .map(build_frontend_symbol)
        .to_vec();
    let mut snapshot = build_snapshot(
        symbols,
        vec![
            plugged_in,
            build_edge(CREATE_BACKEND, READ_VALUE, EdgeKind::Calls),
        ],
    );

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    let map = build_map(&snapshot);
    let root_edges: Vec<String> = map.find_level(None).map_or_else(Vec::new, |level| {
        level
            .edges
            .iter()
            .map(|edge| format!("{} > {} {:?}", edge.from, edge.to, edge.kinds))
            .collect()
    });

    assert_eq!(
        root_edges,
        ["frontend:mock > frontend:eform {Calls: 1, References: 1}"]
    );
    assert_eq!(count_cycles(&map), 0);
}

fn list_root_edges(map: &DependencyMap) -> Vec<String> {
    map.find_level(None).map_or_else(Vec::new, |level| {
        level
            .edges
            .iter()
            .map(|edge| format!("{} > {}", edge.from, edge.to))
            .collect()
    })
}

#[test]
fn a_request_sent_through_a_wrapper_leaves_from_the_wrapper_unit() {
    const FETCH_SESSION: &str = "ts:web/src/platform/session.ts:fetchSession";
    const API_FETCH: &str = "ts:web/src/api/client.ts:apiFetch";
    const ME: &str = "cs:Ims.Api:M:Ims.Api.Auth.AuthController.Me";

    let mut me = build_located(ME, "AuthController.Me", "Ims.Api/Auth/AuthController.cs");

    me.entrypoint = build_typed_entrypoint(ME, "GET /api/auth/me", EntrypointKind::Http).entrypoint;

    let mut snapshot = build_snapshot(
        vec![
            build_frontend_symbol(FETCH_SESSION),
            build_frontend_symbol(API_FETCH),
            me,
        ],
        vec![build_edge(FETCH_SESSION, API_FETCH, EdgeKind::Calls)],
    );

    snapshot.projects = vec![
        build_project("Ims.Api"),
        ProjectEntry {
            path: "web/tsconfig.json".to_owned(),
            assembly: None,
            status: ProjectStatus::Analyzed,
            reason: None,
            references: Vec::new(),
        },
    ];
    snapshot.outbound_requests = vec![OutboundRequest {
        from: FETCH_SESSION.to_owned(),
        target: RequestTarget::Http {
            method: "GET".to_owned(),
            path: "/api/auth/me".to_owned(),
        },
        speculative: false,
        evidence: None,
        via: Some(API_FETCH.to_owned()),
    }];

    let root_edges = list_root_edges(&build_map(&snapshot));

    assert!(
        root_edges.contains(&"frontend:api > backend:Ims.Api".to_owned()),
        "{root_edges:?}"
    );
    assert!(
        root_edges.contains(&"frontend:platform > frontend:api".to_owned()),
        "{root_edges:?}"
    );
    assert!(
        !root_edges.contains(&"frontend:platform > backend:Ims.Api".to_owned()),
        "{root_edges:?}"
    );
}
