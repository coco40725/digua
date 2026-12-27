mod support;

use std::collections::BTreeSet;

use digua_core::link::LinkedRequests;
use digua_core::schema::{
    DbAccess, Dispatch, Edge, EdgeKind, EdgeResolution, EntityChange, Entrypoint, EntrypointKind,
    Evidence, ProjectEntry, ProjectStatus, Snapshot, SourceLocation, Symbol, TypeDeclaration,
    TypeDeclarationKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{SystemUse, SystemUseKind, build_system_map};
use digua_core::view::{
    ReportExtensions, ReportInputs, ViewData, ViewEdge, ViewEdgeKind, build_view_data,
    compose_report_extensions,
};
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const SERVICE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Load";
const BOTH_JOB: &str = "cs:Shop.Api:M:Shop.Api.Codes.BothJob.Run";
const KNOWN_DB_SET: &str = "cs:Shop.Api:P:Shop.Api.ShopDbContext.Orders";
const FOREIGN_DB_SET: &str = "cs:Vendor.Data:P:Vendor.Data.VendorContext.Orders";

fn build_shop(db_set_id: &str) -> Snapshot {
    let mut snapshot = build_snapshot(
        vec![Symbol {
            name: "OrderService.Load".to_owned(),
            ..build_symbol(SERVICE, "same")
        }],
        Vec::new(),
    );

    snapshot.projects = vec![ProjectEntry {
        path: "backend/Shop.Api/Shop.Api.csproj".to_owned(),
        assembly: Some("Shop.Api".to_owned()),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];
    snapshot.db_access = vec![DbAccess {
        via: Some(db_set_id.to_owned()),
        ..build_db_access(SERVICE, "SELECT id FROM orders")
    }];

    snapshot
}

fn build_shop_view(db_set_id: &str) -> ViewData {
    let snapshot = build_shop(db_set_id);
    let report = trace_impact(&snapshot, &snapshot);
    let inputs = ReportInputs {
        traced_symbols: report.traced_symbols(),
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&snapshot, &snapshot, inputs);

    build_view_data(&report, (&snapshot, &snapshot), extensions)
}

fn has_direct_read(view: &ViewData) -> bool {
    view.edges.iter().any(|edge| {
        edge.from == SERVICE && edge.to == "table:orders" && edge.kind == ViewEdgeKind::Reads
    })
}

fn list_service_uses(view: &ViewData) -> Vec<SystemUse> {
    view.architecture
        .iter()
        .flat_map(|architecture| &architecture.map.projects)
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .filter(|class| class.key == "cs:Shop.Api.Orders.OrderService")
        .flat_map(|class| class.uses.clone())
        .collect()
}

#[test]
fn sql_through_a_db_set_outside_every_project_reads_the_table_directly() {
    let view = build_shop_view(FOREIGN_DB_SET);
    let direct_use = SystemUse {
        target: "table:orders".to_owned(),
        kind: SystemUseKind::Reads,
        member: Some("Load".to_owned()),
        target_member: None,
        registration: None,
        structural: false,
    };

    assert!(has_direct_read(&view));
    assert!(list_service_uses(&view).contains(&direct_use));
}

#[test]
fn sql_through_a_db_set_of_a_known_project_goes_through_the_db_set() {
    let view = build_shop_view(KNOWN_DB_SET);
    let uses = list_service_uses(&view);

    assert!(!has_direct_read(&view));
    assert!(
        uses.iter()
            .any(|service_use| service_use.target == "class:cs:Shop.Api.ShopDbContext")
    );
}

#[test]
fn map_projects_only_head_edges_and_skips_lines_found_in_the_base() {
    const REPOSITORY: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.Save";
    let mut head = build_shop(KNOWN_DB_SET);

    head.symbols.push(Symbol {
        name: "OrderRepository.Save".to_owned(),
        ..build_symbol(REPOSITORY, "same")
    });

    let head_edge = ViewEdge::new(SERVICE, REPOSITORY, ViewEdgeKind::Calls);
    let base_edge = ViewEdge {
        from_base: true,
        ..ViewEdge::new(REPOSITORY, SERVICE, ViewEdgeKind::Calls)
    };
    let map = build_system_map(
        &head,
        &LinkedRequests::default(),
        &[head_edge, base_edge],
        &BTreeSet::default(),
    );
    let call_targets: Vec<String> = map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .flat_map(|class| {
            class
                .uses
                .iter()
                .map(move |class_use| format!("{}>{}", class.key, class_use.target))
        })
        .filter(|call| !call.contains("table:") && !call.contains("ShopDbContext"))
        .collect();

    assert_eq!(
        call_targets,
        ["cs:Shop.Api.Orders.OrderService>class:cs:Shop.Api.Orders.OrderRepository"]
    );
}

#[test]
fn dispatch_adds_a_runs_use_to_the_running_class_with_its_registration() {
    const HANDLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.LoadHandler.Execute";
    const CONTRACT: &str = "cs:Shop.Api:M:Shop.Api.Orders.IHandler.Execute";
    let registration = Evidence {
        path: "backend/Shop.Api/Startup.cs".to_owned(),
        line: 12,
        touch_lines: Vec::new(),
    };
    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.symbols.push(Symbol {
        name: "LoadHandler.Execute".to_owned(),
        ..build_symbol(HANDLER, "same")
    });
    snapshot.dispatches = vec![Dispatch {
        from: SERVICE.to_owned(),
        via: CONTRACT.to_owned(),
        to: HANDLER.to_owned(),
        evidence: None,
        registration: Some(registration.clone()),
    }];

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let runs_use = SystemUse {
        target: "class:cs:Shop.Api.Orders.LoadHandler".to_owned(),
        kind: SystemUseKind::Runs,
        member: Some("Load".to_owned()),
        target_member: Some("Execute".to_owned()),
        registration: Some(registration),
        structural: false,
    };

    assert!(
        list_service_uses(&view).contains(&runs_use),
        "{:?}",
        list_service_uses(&view)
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

fn list_changing_routes(entity_saves: &[&str]) -> Vec<(String, bool)> {
    const JOB: &str = "cs:Shop.Api:M:Shop.Api.Orders.RenameJob.Run";
    const RENAME: &str = "cs:Shop.Api:M:Shop.Api.Orders.Order.Rename";
    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.symbols.extend([
        build_typed_entrypoint(JOB, "RenameJob.Run", EntrypointKind::Job),
        build_symbol(RENAME, "same"),
    ]);
    snapshot.edges = vec![
        build_edge(JOB, SERVICE, EdgeKind::Calls),
        build_edge(JOB, RENAME, EdgeKind::Calls),
    ];
    snapshot.entity_changes = ["orders", "order_labels"]
        .map(|table| EntityChange {
            from: RENAME.to_owned(),
            table: table.to_owned(),
            evidence: None,
        })
        .into();
    snapshot.entity_saves = entity_saves.iter().map(|id| (*id).to_owned()).collect();

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());

    view.architecture
        .iter()
        .flat_map(|architecture| &architecture.catalog)
        .flat_map(|entry| &entry.routes)
        .map(|route| (route.label.clone(), route.writes))
        .collect()
}

#[test]
fn changed_entities_are_written_when_the_route_saves() {
    assert_eq!(
        list_changing_routes(&[SERVICE]),
        [
            ("order_labels".to_owned(), true),
            ("orders".to_owned(), true)
        ]
    );
}

#[test]
fn changed_entities_are_not_written_when_nothing_on_the_route_saves() {
    assert_eq!(list_changing_routes(&[]), [("orders".to_owned(), false)]);
}

#[test]
fn background_job_entry_carries_the_line_that_registers_it_with_the_host() {
    const JOB: &str = "cs:Shop.Api:M:Shop.Api.Orders.CleanupService.ExecuteAsync";
    let registration = Evidence {
        path: "backend/Shop.Api/Startup.cs".to_owned(),
        line: 20,
        touch_lines: Vec::new(),
    };
    let mut snapshot = build_shop(KNOWN_DB_SET);

    snapshot.symbols.push(Symbol {
        name: "CleanupService.ExecuteAsync".to_owned(),
        entrypoint: Some(Entrypoint {
            kind: EntrypointKind::Job,
            route: "CleanupService".to_owned(),
            registration: Some(registration.clone()),
        }),
        ..build_symbol(JOB, "same")
    });

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let entry = view
        .architecture
        .iter()
        .flat_map(|architecture| &architecture.map.entrypoints)
        .find(|entry| entry.label == "CleanupService");

    assert_eq!(
        entry.and_then(|entry| entry.registration.clone()),
        Some(registration)
    );
}

fn build_frontend_file_symbol(id: &str) -> Symbol {
    let mut symbol = build_symbol(id, "same");
    let path = id.trim_start_matches("ts:").split(':').next().unwrap_or(id);

    path.clone_into(&mut symbol.location.path);

    symbol
}

#[test]
fn an_object_literal_implementation_is_marked_structural_and_a_class_one_is_not() {
    const SAVE: &str = "ts:web/src/port.ts:SyncPort.save";
    const CLASS_SAVE: &str = "ts:web/src/ClassPort.ts:ClassPort.save";
    const CREATE_PORT: &str = "ts:web/src/session.ts:createPort";
    let structural_edge = Edge {
        resolution: EdgeResolution::Structural,
        ..build_edge(SAVE, CREATE_PORT, EdgeKind::Implements)
    };
    let mut snapshot = build_snapshot(
        [CLASS_SAVE, CREATE_PORT]
            .map(build_frontend_file_symbol)
            .to_vec(),
        vec![
            build_edge(SAVE, CLASS_SAVE, EdgeKind::Implements),
            structural_edge,
        ],
    );

    snapshot.projects = vec![ProjectEntry {
        path: "web/tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let flags_by_target: Vec<(String, bool)> = view
        .architecture
        .iter()
        .flat_map(|architecture| &architecture.map.projects)
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .filter(|class| class.key == "ts:web/src/port.ts")
        .flat_map(|class| &class.uses)
        .map(|class_use| (class_use.target.clone(), class_use.structural))
        .collect();

    assert_eq!(
        flags_by_target,
        [
            ("class:ts:web/src/ClassPort.ts".to_owned(), false),
            ("class:ts:web/src/session.ts".to_owned(), true),
        ]
    );
}
