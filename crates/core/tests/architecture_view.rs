use std::collections::BTreeMap;

use digua_core::schema::EntrypointKind;
use digua_core::trace::TableImpact;
use digua_core::trace::sql::SqlOperation;
use digua_core::view::ColumnAccess;
use digua_core::view::architecture::{
    ArchitectureView, CatalogRoute, CatalogSection, DatabaseSources, FolderNode, RouteEndKind,
    SystemClass, SystemEntrypoint, SystemMap, SystemMemberRef, SystemModule, SystemProject,
    SystemRegion, SystemUse, SystemUseKind, build_architecture_view, is_test_location,
};

fn build_class(key: &str, path: &str, uses: Vec<SystemUse>) -> SystemClass {
    SystemClass {
        key: key.to_owned(),
        name: key.rsplit(['.', '/']).next().unwrap_or(key).to_owned(),
        path: path.to_owned(),
        members: Vec::new(),
        uses,
        member_signatures: BTreeMap::new(),
        member_summaries: BTreeMap::new(),
    }
}

fn build_file(path: &str) -> SystemClass {
    build_class(&format!("ts:{path}"), path, Vec::new())
}

fn build_type(name: &str) -> SystemClass {
    build_class(&format!("cs:{name}"), &format!("{name}.cs"), Vec::new())
}

fn build_use(
    member: &str,
    target: &str,
    target_member: Option<&str>,
    kind: SystemUseKind,
) -> SystemUse {
    SystemUse {
        target: target.to_owned(),
        kind,
        member: Some(member.to_owned()),
        target_member: target_member.map(str::to_owned),
    }
}

fn build_lineage_use(target: &str, kind: SystemUseKind) -> SystemUse {
    SystemUse {
        target: target.to_owned(),
        kind,
        member: None,
        target_member: None,
    }
}

fn build_module(name: &str, classes: Vec<SystemClass>) -> SystemModule {
    SystemModule {
        name: name.to_owned(),
        classes,
    }
}

fn build_project(name: &str, region: SystemRegion, modules: Vec<SystemModule>) -> SystemProject {
    SystemProject {
        name: name.to_owned(),
        path: format!("{name}/project"),
        region,
        modules,
    }
}

fn build_entry(kind: EntrypointKind, label: &str, class: &str, member: &str) -> SystemEntrypoint {
    let kind_name = match kind {
        EntrypointKind::Http => "http",
        EntrypointKind::Graphql => "graphql",
        EntrypointKind::Grpc => "grpc",
        EntrypointKind::Job => "job",
        EntrypointKind::Main => "main",
        EntrypointKind::Page => "page",
    };

    SystemEntrypoint {
        id: format!("{kind_name}:{label}"),
        kind,
        label: label.to_owned(),
        class: class.to_owned(),
        member: member.to_owned(),
        renders: Vec::new(),
    }
}

fn build_map(projects: Vec<SystemProject>, entrypoints: Vec<SystemEntrypoint>) -> SystemMap {
    SystemMap {
        projects,
        links: Vec::new(),
        entrypoints,
    }
}

fn build_backend_map(classes: Vec<SystemClass>, entrypoints: Vec<SystemEntrypoint>) -> SystemMap {
    let module = build_module("Shop", classes);
    let project = build_project("Shop", SystemRegion::Backend, vec![module]);

    build_map(vec![project], entrypoints)
}

fn build_view(map: SystemMap) -> ArchitectureView {
    build_architecture_view(map, &DatabaseSources::default())
}

fn describe_tree(folder: &FolderNode) -> Vec<String> {
    folder
        .folders
        .iter()
        .flat_map(|child| {
            let own_line = format!("{}({})", child.label, child.file_count);
            let nested_lines = describe_tree(child)
                .into_iter()
                .map(|line| format!("  {line}"));

            std::iter::once(own_line).chain(nested_lines)
        })
        .collect()
}

fn find_root(view: &ArchitectureView, project_name: &str) -> Option<FolderNode> {
    let project = view
        .groups
        .iter()
        .find(|project| project.name == project_name);

    project.map(|project| project.root.clone())
}

fn describe_route_names(route: &CatalogRoute) -> Vec<String> {
    route
        .paths
        .iter()
        .map(|path| {
            let names: Vec<&str> = path.hops.iter().map(|hop| hop.name.as_str()).collect();

            names.join(" > ")
        })
        .collect()
}

fn build_web_project() -> SystemProject {
    build_project(
        "web",
        SystemRegion::Frontend,
        vec![
            build_module(".", vec![build_file("web/main.ts")]),
            build_module(
                "src/eform/productionRecord/pages",
                vec![
                    build_file("web/src/eform/productionRecord/pages/RecordPage.tsx"),
                    build_file("web/src/eform/productionRecord/pages/HomePage.tsx"),
                ],
            ),
            build_module(
                "src/eform/productionRecord/hooks",
                vec![build_file(
                    "web/src/eform/productionRecord/hooks/useRecord.ts",
                )],
            ),
            build_module("src/api", vec![build_file("web/src/api/client.ts")]),
            build_module(
                "e2e/support",
                vec![build_file("web/e2e/support/drivers.ts")],
            ),
        ],
    )
}

fn build_loop_map() -> SystemMap {
    let first = build_class(
        "cs:A",
        "A.cs",
        vec![
            build_use("Run", "class:cs:B", Some("Go"), SystemUseKind::Calls),
            build_use("Run", "table:t1", None, SystemUseKind::Reads),
        ],
    );
    let second = build_class(
        "cs:B",
        "B.cs",
        vec![
            build_use("Go", "class:cs:A", Some("Run"), SystemUseKind::Calls),
            build_use("Go", "table:t2", None, SystemUseKind::Writes),
        ],
    );
    let job = build_entry(EntrypointKind::Job, "A.Run", "cs:A", "Run");

    build_backend_map(vec![first, second], vec![job])
}

fn build_page_map() -> SystemMap {
    let page = build_class(
        "ts:web/src/OrdersPage.tsx",
        "web/src/OrdersPage.tsx",
        vec![
            build_use(
                "OrdersPage",
                "class:cs:OrderController",
                Some("Update"),
                SystemUseKind::Requests,
            ),
            build_use(
                "OrdersPage",
                "class:cs:OrderController",
                Some("List"),
                SystemUseKind::Requests,
            ),
            build_use(
                "OrdersPage",
                "class:cs:Hidden",
                Some("Ping"),
                SystemUseKind::Requests,
            ),
        ],
    );
    let controller = build_class(
        "cs:OrderController",
        "OrderController.cs",
        vec![
            build_use("Update", "table:shop.orders", None, SystemUseKind::Writes),
            build_use("Update", "external:mailer", None, SystemUseKind::Calls),
        ],
    );
    let entrypoints = vec![
        build_entry(
            EntrypointKind::Page,
            "/orders",
            "ts:web/src/OrdersPage.tsx",
            "OrdersPage",
        ),
        build_entry(
            EntrypointKind::Http,
            "PUT /orders/{id}",
            "cs:OrderController",
            "Update",
        ),
        build_entry(
            EntrypointKind::Http,
            "GET /orders",
            "cs:OrderController",
            "List",
        ),
    ];

    build_backend_map(vec![page, controller, build_type("Hidden")], entrypoints)
}

fn find_catalog_routes(view: &ArchitectureView, label: &str) -> Vec<CatalogRoute> {
    let entry = view.catalog.iter().find(|entry| entry.label == label);

    entry.map_or_else(Vec::new, |entry| entry.routes.clone())
}

fn build_table_sources(
    schema_tables: &[&str],
    table_databases: &[(&str, &str)],
    database_kinds: &[&str],
) -> DatabaseSources {
    DatabaseSources {
        schema_tables: schema_tables
            .iter()
            .map(|name| (*name).to_owned())
            .collect(),
        table_databases: table_databases
            .iter()
            .map(|(table, kind)| ((*table).to_owned(), (*kind).to_owned()))
            .collect(),
        database_kinds: database_kinds
            .iter()
            .map(|kind| (*kind).to_owned())
            .collect(),
        ..DatabaseSources::default()
    }
}

fn describe_databases(view: &ArchitectureView) -> Vec<String> {
    view.databases
        .iter()
        .map(|group| {
            let names: Vec<&str> = group
                .tables
                .iter()
                .map(|table| table.name.as_str())
                .collect();

            format!("{}: {}", group.kind, names.join(","))
        })
        .collect()
}

fn build_column_access(table: &str, operation: SqlOperation) -> ColumnAccess {
    ColumnAccess {
        from: "cs:Shop#Save".to_owned(),
        table: table.to_owned(),
        operation,
        columns: Vec::new(),
        sql: String::new(),
    }
}

#[test]
fn overrides_become_extends_and_implementations_become_implements_but_calls_do_not() {
    let interface = build_class(
        "cs:Mcp.IHandler",
        "IHandler.cs",
        vec![build_lineage_use(
            "class:cs:Mcp.Handler`1",
            SystemUseKind::Implements,
        )],
    );
    let base = build_class(
        "cs:Mcp.Handler`1",
        "Handler.cs",
        vec![build_lineage_use(
            "class:cs:Mcp.DailyHandler",
            SystemUseKind::Overrides,
        )],
    );
    let child = build_class(
        "cs:Mcp.DailyHandler",
        "DailyHandler.cs",
        vec![build_lineage_use(
            "class:cs:Mcp.Handler`1",
            SystemUseKind::Calls,
        )],
    );

    let view = build_view(build_backend_map(vec![interface, base, child], Vec::new()));

    let child_lineage = &view.lineage["cs:Mcp.DailyHandler"];
    let base_lineage = &view.lineage["cs:Mcp.Handler`1"];

    assert_eq!(child_lineage.extends, vec!["cs:Mcp.Handler`1"]);
    assert_eq!(child_lineage.implements.len(), 0);
    assert_eq!(base_lineage.implements, vec!["cs:Mcp.IHandler"]);
    assert_eq!(base_lineage.extends.len(), 0);
    assert!(!view.lineage.contains_key("cs:Mcp.IHandler"));
}

#[test]
fn lineage_lists_each_parent_once_in_first_seen_order() {
    let target = "class:cs:Child";
    let second = build_class(
        "cs:Second",
        "Second.cs",
        vec![build_lineage_use(target, SystemUseKind::Implements)],
    );
    let first = build_class(
        "cs:First",
        "First.cs",
        vec![
            build_lineage_use(target, SystemUseKind::Implements),
            build_lineage_use(target, SystemUseKind::Implements),
        ],
    );

    let view = build_view(build_backend_map(vec![second, first], Vec::new()));

    assert_eq!(
        view.lineage["cs:Child"].implements,
        vec!["cs:Second", "cs:First"]
    );
}

#[test]
fn catalog_sections_split_pages_apis_and_jobs_and_leave_nested_graphql_fields_out() {
    let entrypoints = vec![
        build_entry(
            EntrypointKind::Page,
            "/orders",
            "ts:web/Orders.tsx",
            "Orders",
        ),
        build_entry(EntrypointKind::Http, "PUT /orders", "cs:Api", "Put"),
        build_entry(EntrypointKind::Grpc, "Orders.Get", "cs:Api", "Get"),
        build_entry(
            EntrypointKind::Graphql,
            "Query.orders",
            "cs:Query",
            "Orders",
        ),
        build_entry(
            EntrypointKind::Graphql,
            "Mutation.updateOrder",
            "cs:Mutation",
            "Update",
        ),
        build_entry(
            EntrypointKind::Graphql,
            "Order.items",
            "cs:OrderType",
            "Items",
        ),
        build_entry(EntrypointKind::Job, "Reconcile.Run", "cs:Job", "Run"),
        build_entry(EntrypointKind::Main, "Program.Main", "cs:Program", "Main"),
    ];

    let view = build_view(build_backend_map(Vec::new(), entrypoints));

    let sections: BTreeMap<&str, Option<CatalogSection>> = view
        .catalog
        .iter()
        .map(|entry| (entry.label.as_str(), entry.section))
        .collect();

    assert_eq!(sections["/orders"], Some(CatalogSection::Page));
    assert_eq!(sections["PUT /orders"], Some(CatalogSection::Api));
    assert_eq!(sections["Orders.Get"], Some(CatalogSection::Api));
    assert_eq!(sections["Query.orders"], Some(CatalogSection::Api));
    assert_eq!(sections["Mutation.updateOrder"], Some(CatalogSection::Api));
    assert_eq!(sections["Order.items"], None);
    assert_eq!(sections["Reconcile.Run"], Some(CatalogSection::Job));
    assert_eq!(sections["Program.Main"], Some(CatalogSection::Job));
}

#[test]
fn catalog_entry_key_is_kind_and_label() {
    let entry = build_entry(
        EntrypointKind::Graphql,
        "Query.orders",
        "cs:Query",
        "Orders",
    );

    let view = build_view(build_backend_map(Vec::new(), vec![entry]));

    assert_eq!(view.catalog[0].key, "graphql:Query.orders");
}

#[test]
fn catalog_puts_test_pages_last_and_sorts_labels_like_the_viewer() {
    let test_page = build_class("ts:web/tests/Draft.tsx", "web/tests/Draft.tsx", Vec::new());
    let page = build_class("ts:web/src/Orders.tsx", "web/src/Orders.tsx", Vec::new());
    let entrypoints = vec![
        build_entry(
            EntrypointKind::Page,
            "/a-draft",
            "ts:web/tests/Draft.tsx",
            "Draft",
        ),
        build_entry(
            EntrypointKind::Page,
            "/Orders",
            "ts:web/src/Orders.tsx",
            "Orders",
        ),
        build_entry(EntrypointKind::Job, "Zeta.Run", "cs:Web.tests.Zeta", "Run"),
        build_entry(
            EntrypointKind::Page,
            "/orders",
            "ts:web/src/Orders.tsx",
            "Orders",
        ),
    ];

    let view = build_view(build_backend_map(vec![test_page, page], entrypoints));

    let labels: Vec<(&str, bool)> = view
        .catalog
        .iter()
        .map(|entry| (entry.label.as_str(), entry.is_test))
        .collect();

    assert_eq!(
        labels,
        vec![
            ("/orders", false),
            ("/Orders", false),
            ("Zeta.Run", false),
            ("/a-draft", true)
        ]
    );
}

#[test]
fn job_routes_are_one_per_end_with_writes_first_and_stop_at_loops() {
    let view = build_view(build_loop_map());

    let routes = find_catalog_routes(&view, "A.Run");

    let summaries: Vec<(&str, &str, bool, Option<RouteEndKind>)> = routes
        .iter()
        .map(|route| {
            (
                route.key.as_str(),
                route.label.as_str(),
                route.writes,
                route.end_kind,
            )
        })
        .collect();

    assert_eq!(
        summaries,
        vec![
            ("job:A.Run|table:t2", "t2", true, Some(RouteEndKind::Write)),
            ("job:A.Run|table:t1", "t1", false, Some(RouteEndKind::Read)),
        ]
    );
    assert_eq!(routes[0].ends.len(), 1);
    assert_eq!(routes[0].ends[0].target, "table:t2");
    assert_eq!(
        routes[0].paths[0].key,
        "route:job:A.Run|class:cs:A#Run>class:cs:B#Go>table:t2"
    );
    assert_eq!(describe_route_names(&routes[0]), vec!["A.Run > Go > t2"]);
}

#[test]
fn end_reached_by_a_read_and_a_later_write_counts_as_written_and_keeps_the_first_trail() {
    let first = build_class(
        "cs:A",
        "A.cs",
        vec![
            build_use("Run", "table:t1", None, SystemUseKind::Reads),
            build_use("Run", "class:cs:B", Some("Go"), SystemUseKind::Calls),
        ],
    );
    let second = build_class(
        "cs:B",
        "B.cs",
        vec![build_use("Go", "table:t1", None, SystemUseKind::Writes)],
    );
    let job = build_entry(EntrypointKind::Job, "A.Run", "cs:A", "Run");

    let view = build_view(build_backend_map(vec![first, second], vec![job]));

    let routes = find_catalog_routes(&view, "A.Run");

    assert_eq!(routes.len(), 1);
    assert!(routes[0].writes);
    assert_eq!(routes[0].end_kind, Some(RouteEndKind::Write));
    assert_eq!(describe_route_names(&routes[0]), vec!["A.Run > t1"]);
}

#[test]
fn service_ends_come_after_tables_and_names_sort_like_the_viewer() {
    let job_class = build_class(
        "cs:Job",
        "Job.cs",
        vec![
            build_use("Run", "external:mailer", None, SystemUseKind::Calls),
            build_use("Run", "table:Zeta", None, SystemUseKind::Reads),
            build_use("Run", "table:alpha", None, SystemUseKind::Reads),
        ],
    );
    let job = build_entry(EntrypointKind::Job, "Job.Run", "cs:Job", "Run");

    let view = build_view(build_backend_map(vec![job_class], vec![job]));

    let routes = find_catalog_routes(&view, "Job.Run");
    let labels: Vec<(&str, Option<RouteEndKind>)> = routes
        .iter()
        .map(|route| (route.label.as_str(), route.end_kind))
        .collect();

    assert_eq!(
        labels,
        vec![
            ("alpha", Some(RouteEndKind::Read)),
            ("Zeta", Some(RouteEndKind::Read)),
            ("mailer", Some(RouteEndKind::Service)),
        ]
    );
}

#[test]
fn page_routes_are_the_declared_apis_it_requests_with_their_ends() {
    let view = build_view(build_page_map());

    let routes = find_catalog_routes(&view, "/orders");

    let labels: Vec<&str> = routes.iter().map(|route| route.label.as_str()).collect();

    assert_eq!(labels, vec!["PUT /orders/{id}", "GET /orders"]);

    let update = &routes[0];

    assert_eq!(update.key, "page:/orders|class:cs:OrderController#Update");
    assert!(update.writes);
    assert_eq!(update.end_kind, None);

    let end_targets: Vec<&str> = update.ends.iter().map(|end| end.target.as_str()).collect();

    assert_eq!(end_targets, vec!["table:shop.orders", "external:mailer"]);
    assert_eq!(
        describe_route_names(update),
        vec![
            "/orders > PUT /orders/{id} > shop.orders",
            "/orders > PUT /orders/{id} > mailer"
        ]
    );
}

#[test]
fn page_route_without_ends_keeps_the_request_as_its_path() {
    let view = build_view(build_page_map());

    let routes = find_catalog_routes(&view, "/orders");

    let list = &routes[1];

    assert!(!list.writes);
    assert_eq!(list.ends.len(), 0);
    assert_eq!(list.paths.len(), 1);
    assert_eq!(
        list.paths[0].key,
        "route:page:/orders|class:ts:web/src/OrdersPage.tsx#OrdersPage>class:cs:OrderController#List"
    );
    assert_eq!(describe_route_names(list), vec!["/orders > GET /orders"]);
}

#[test]
fn page_walk_starts_from_every_rendered_component() {
    let shell = build_class("ts:web/src/Shell.tsx", "web/src/Shell.tsx", Vec::new());
    let panel = build_class(
        "ts:web/src/Panel.tsx",
        "web/src/Panel.tsx",
        vec![build_use(
            "Panel",
            "class:cs:Api",
            Some("Get"),
            SystemUseKind::Requests,
        )],
    );
    let api = build_type("Api");
    let mut page = build_entry(
        EntrypointKind::Page,
        "/panel",
        "ts:web/src/Shell.tsx",
        "Shell",
    );

    page.renders = vec![SystemMemberRef {
        class: "ts:web/src/Panel.tsx".to_owned(),
        member: "Panel".to_owned(),
    }];

    let endpoint = build_entry(EntrypointKind::Http, "GET /api", "cs:Api", "Get");

    let view = build_view(build_backend_map(
        vec![shell, panel, api],
        vec![page, endpoint],
    ));

    let labels: Vec<String> = find_catalog_routes(&view, "/panel")
        .into_iter()
        .map(|route| route.label)
        .collect();

    assert_eq!(labels, vec!["GET /api"]);
}

#[test]
fn page_requesting_one_api_twice_keeps_one_route_on_the_first_trail() {
    let page_uses = vec![
        build_use("Page", "class:cs:Api", Some("Get"), SystemUseKind::Requests),
        build_use(
            "Page",
            "class:ts:web/src/useApi.ts",
            Some("useApi"),
            SystemUseKind::Calls,
        ),
    ];
    let page = build_class("ts:web/src/Page.tsx", "web/src/Page.tsx", page_uses);
    let hook_use = build_use(
        "useApi",
        "class:cs:Api",
        Some("Get"),
        SystemUseKind::Requests,
    );
    let hook = build_class("ts:web/src/useApi.ts", "web/src/useApi.ts", vec![hook_use]);
    let entrypoints = vec![
        build_entry(EntrypointKind::Page, "/page", "ts:web/src/Page.tsx", "Page"),
        build_entry(EntrypointKind::Http, "GET /api", "cs:Api", "Get"),
    ];

    let view = build_view(build_backend_map(
        vec![page, hook, build_type("Api")],
        entrypoints,
    ));

    let routes = find_catalog_routes(&view, "/page");

    assert_eq!(routes.len(), 1);
    assert_eq!(describe_route_names(&routes[0]), vec!["/page > GET /api"]);
}

#[test]
fn frontend_project_splits_into_boxes_by_two_folders_under_src() {
    let classes = |path: &str| vec![build_file(path)];
    let modules = vec![
        build_module(".", classes("frontend/vite.config.ts")),
        build_module("src", classes("frontend/src/main.tsx")),
        build_module(
            "src/eform/engine",
            classes("frontend/src/eform/engine/runtime.ts"),
        ),
        build_module(
            "src/eform/engine/model",
            classes("frontend/src/eform/engine/model/field.ts"),
        ),
        build_module(
            "src/eform/productionRecord/pages",
            classes("frontend/src/eform/productionRecord/pages/RecordPage.tsx"),
        ),
        build_module("src/lib", classes("frontend/src/lib/dates.ts")),
        build_module("e2e/support", classes("frontend/e2e/support/drivers.ts")),
    ];
    let project = build_project("frontend", SystemRegion::Frontend, modules);

    let view = build_view(build_map(vec![project], Vec::new()));

    let boxes: Vec<String> = view
        .groups
        .iter()
        .map(|group| {
            let names: Vec<&str> = group
                .modules
                .iter()
                .map(|module| module.name.as_str())
                .collect();

            format!("{}: {}", group.name, names.join(", "))
        })
        .collect();

    assert_eq!(
        boxes,
        vec![
            "frontend: .",
            "src: src",
            "eform/engine: src/eform/engine, src/eform/engine/model",
            "eform/productionRecord: src/eform/productionRecord/pages",
            "lib: src/lib",
            "e2e/support: e2e/support",
        ]
    );
    assert!(view.groups.iter().all(|group| group.region == SystemRegion::Frontend && group.path == "frontend/project"));
}

#[test]
fn map_project_modules_list_class_keys() {
    let project = build_project(
        "Shop.Api",
        SystemRegion::Backend,
        vec![build_module(
            "Shop.Api.Orders",
            vec![build_type("Shop.Api.Orders.OrderService")],
        )],
    );

    let view = build_view(build_map(vec![project], Vec::new()));

    assert_eq!(
        view.groups[0].modules[0].classes,
        vec!["cs:Shop.Api.Orders.OrderService"]
    );
}

#[test]
fn frontend_box_root_lists_its_own_files_and_feature_folders() {
    let view = build_view(build_map(vec![build_web_project()], Vec::new()));

    let names: Vec<&str> = view
        .groups
        .iter()
        .map(|group| group.name.as_str())
        .collect();
    let web_root = find_root(&view, "web").unwrap();
    let api_root = find_root(&view, "api").unwrap();

    assert_eq!(
        names,
        vec!["web", "eform/productionRecord", "api", "e2e/support"]
    );
    assert_eq!(web_root.key, "project:web");
    assert_eq!(web_root.classes, vec!["ts:web/main.ts"]);
    assert_eq!(web_root.folders.len(), 0);
    assert_eq!(api_root.classes, vec!["ts:web/src/api/client.ts"]);
    assert_eq!(api_root.file_count, 1);
}

#[test]
fn folders_under_src_move_up_to_the_box_top_level() {
    let modules = vec![
        build_module(".", vec![build_file("web/main.ts")]),
        build_module("src/lib/x/y", vec![build_file("web/src/lib/x/y/run.ts")]),
    ];
    let project = build_project("lib/x", SystemRegion::Frontend, modules);

    let view = build_view(build_map(vec![project], Vec::new()));
    let root = find_root(&view, "lib/x").unwrap();

    assert_eq!(describe_tree(&root), vec!["lib/x/y(1)"]);
    assert_eq!(root.folders[0].key, "module:lib/x/src/lib/x/y");
}

#[test]
fn folder_tree_keeps_two_levels_and_groups_deeper_folders_by_relative_path() {
    let deep = build_project(
        "web-deep",
        SystemRegion::Backend,
        vec![
            build_module(
                "src/eform/productionRecord/sections",
                vec![build_file(
                    "web/src/eform/productionRecord/sections/Head.tsx",
                )],
            ),
            build_module(
                "src/eform/productionRecord/sections/guided",
                vec![
                    build_file("web/src/eform/productionRecord/sections/guided/Step.tsx"),
                    build_file("web/src/eform/productionRecord/sections/guided/Next.tsx"),
                ],
            ),
            build_module(
                "src/eform/processPatrol",
                vec![build_file("web/src/eform/processPatrol/Patrol.tsx")],
            ),
            build_module("src/api", vec![build_file("web/src/api/client.ts")]),
        ],
    );
    let slashed = SystemProject {
        modules: deep
            .modules
            .iter()
            .map(|module| build_module(&module.name.replace('/', "."), module.classes.clone()))
            .collect(),
        ..deep
    };

    let view = build_view(build_map(vec![slashed], Vec::new()));
    let root = find_root(&view, "web-deep").unwrap();

    assert_eq!(
        describe_tree(&root),
        vec![
            "api(1)",
            "eform(4)",
            "  processPatrol(1)",
            "  productionRecord.sections(1)",
            "  productionRecord.sections.guided(2)",
        ]
    );
}

#[test]
fn backend_namespaces_split_on_dots_and_a_single_top_namespace_is_flattened() {
    let backend = build_project(
        "Shop.Api",
        SystemRegion::Backend,
        vec![
            build_module("Shop.Api", vec![build_type("Shop.Api.Program")]),
            build_module(
                "Shop.Api.Orders",
                vec![build_type("Shop.Api.Orders.OrderService")],
            ),
            build_module(
                "Shop.Api.Orders.Rules",
                vec![build_type("Shop.Api.Orders.Rules.PriceRule")],
            ),
        ],
    );

    let view = build_view(build_map(vec![backend], Vec::new()));
    let root = find_root(&view, "Shop.Api").unwrap();

    assert_eq!(root.classes, vec!["cs:Shop.Api.Program"]);
    assert_eq!(describe_tree(&root), vec!["Orders(2)", "  Rules(1)"]);
    assert_eq!(root.folders[0].key, "module:Shop.Api/Shop.Api.Orders");
    assert_eq!(
        root.folders[0].folders[0].key,
        "module:Shop.Api/Shop.Api.Orders.Rules"
    );
    assert_eq!(root.file_count, 3);
}

#[test]
fn frontend_feature_box_keeps_compacted_folder_key_and_full_path() {
    let view = build_view(build_map(vec![build_web_project()], Vec::new()));

    let root = find_root(&view, "eform/productionRecord").unwrap();

    assert_eq!(root.key, "project:eform/productionRecord");
    assert_eq!(root.classes.len(), 0);
    assert_eq!(describe_tree(&root), vec!["hooks(1)", "pages(2)"]);
    assert_eq!(
        root.folders[1].key,
        "module:eform/productionRecord/src/eform/productionRecord/pages"
    );
    assert_eq!(root.folders[1].path, "src/eform/productionRecord/pages");
    assert_eq!(root.file_count, 3);
}

#[test]
fn frontend_services_are_external_targets_only_frontend_code_calls() {
    let page = build_class(
        "ts:web/src/Page.tsx",
        "web/src/Page.tsx",
        vec![
            build_use("Page", "external:maps", None, SystemUseKind::Calls),
            build_use("Page", "external:analytics", None, SystemUseKind::Calls),
            build_use("Page", "external:mailer", None, SystemUseKind::Calls),
            build_use("Page", "class:cs:Api", Some("Get"), SystemUseKind::Requests),
        ],
    );
    let other_page = build_class(
        "ts:web/src/lib/Other.tsx",
        "web/src/lib/Other.tsx",
        vec![build_use(
            "Other",
            "external:maps",
            None,
            SystemUseKind::Calls,
        )],
    );
    let frontend = build_project(
        "web",
        SystemRegion::Frontend,
        vec![
            build_module("src", vec![page]),
            build_module("src/lib", vec![other_page]),
        ],
    );
    let api = build_class(
        "cs:Api",
        "Api.cs",
        vec![build_use(
            "Get",
            "external:mailer",
            None,
            SystemUseKind::Calls,
        )],
    );
    let backend = build_project(
        "Shop",
        SystemRegion::Backend,
        vec![build_module("Shop", vec![api])],
    );

    let view = build_view(build_map(vec![frontend, backend], Vec::new()));

    assert_eq!(
        view.frontend_services,
        vec!["external:maps", "external:analytics"]
    );
}

#[test]
fn tables_of_one_database_kind_share_a_group_in_schema_order() {
    let sources = build_table_sources(
        &["dbo.orders", "audit.log"],
        &[("dbo.orders", "mysql"), ("audit.log", "mysql")],
        &["mysql"],
    );

    let view = build_architecture_view(build_map(Vec::new(), Vec::new()), &sources);

    assert_eq!(
        describe_databases(&view),
        vec!["mysql: dbo.orders,audit.log"]
    );
}

#[test]
fn ef_core_kinds_come_first_then_known_providers_then_unknown() {
    let table_use = build_use("Read", "table:dbo.V02", None, SystemUseKind::Reads);
    let map = build_backend_map(
        vec![build_class("cs:Reader", "Reader.cs", vec![table_use])],
        Vec::new(),
    );
    let mut sources = build_table_sources(
        &["form_instance", "legacy", "lite"],
        &[
            ("form_instance", "mysql"),
            ("dbo.V02", "sql-server"),
            ("lite", "sqlite"),
        ],
        &["mysql"],
    );

    sources.impact_tables = vec![TableImpact {
        table: "audit".to_owned(),
        operations: vec![SqlOperation::Select],
        heuristic: false,
    }];
    sources
        .table_databases
        .insert("audit".to_owned(), "postgresql".to_owned());

    let view = build_architecture_view(map, &sources);

    assert_eq!(
        describe_databases(&view),
        vec![
            "mysql: form_instance",
            "postgresql: audit",
            "sql-server: dbo.V02",
            "sqlite: lite",
            "unknown: legacy"
        ]
    );
}

#[test]
fn tables_without_a_known_database_go_to_unknown() {
    let sources = build_table_sources(&["orders", "items"], &[], &[]);

    let view = build_architecture_view(build_map(Vec::new(), Vec::new()), &sources);

    assert_eq!(describe_databases(&view), vec!["unknown: orders,items"]);
}

#[test]
fn table_names_list_schema_first_then_other_tables_sorted_once() {
    let uses = vec![
        build_use("Read", "table:zeta", None, SystemUseKind::Reads),
        build_use("Read", "table:alpha", None, SystemUseKind::Reads),
        build_use("Read", "table:orders", None, SystemUseKind::Reads),
    ];
    let map = build_backend_map(
        vec![build_class("cs:Reader", "Reader.cs", uses)],
        Vec::new(),
    );
    let mut sources = build_table_sources(&["orders", "items"], &[], &[]);

    sources.impact_tables = vec![TableImpact {
        table: "zeta".to_owned(),
        operations: vec![SqlOperation::Update],
        heuristic: false,
    }];

    let view = build_architecture_view(map, &sources);

    assert_eq!(
        describe_databases(&view),
        vec!["unknown: orders,items,alpha,zeta"]
    );
}

#[test]
fn table_operations_combine_this_change_and_all_column_access_in_fixed_order() {
    let mut sources = build_table_sources(
        &["form_instance", "quiet"],
        &[("form_instance", "mysql")],
        &["mysql"],
    );

    sources.impact_tables = vec![TableImpact {
        table: "form_instance".to_owned(),
        operations: vec![SqlOperation::Delete, SqlOperation::Select],
        heuristic: false,
    }];
    sources.column_access = vec![
        build_column_access("form_instance", SqlOperation::Other),
        build_column_access("form_instance", SqlOperation::Insert),
        build_column_access("form_instance", SqlOperation::Select),
    ];

    let view = build_architecture_view(build_map(Vec::new(), Vec::new()), &sources);

    let form_instance = &view.databases[0].tables[0];
    let quiet = &view.databases[1].tables[0];

    assert_eq!(
        form_instance.operations,
        vec![
            SqlOperation::Select,
            SqlOperation::Insert,
            SqlOperation::Delete,
            SqlOperation::Other
        ]
    );
    assert_eq!(quiet.operations.len(), 0);
}

#[test]
fn test_locations_are_test_folders_or_test_file_names_in_any_case() {
    assert!(is_test_location("web/tests/Draft.tsx"));
    assert!(is_test_location("web/__tests__/Draft.tsx"));
    assert!(is_test_location("Spec/Draft.tsx"));
    assert!(is_test_location("web/__mocks__/api.ts"));
    assert!(is_test_location("web/Testing/helpers.ts"));
    assert!(is_test_location("web/e2e/support/drivers.ts"));
    assert!(is_test_location("web/src/Orders.test.tsx"));
    assert!(is_test_location("web/src/orders.SPEC.mjs"));
    assert!(is_test_location("web/src/orders.spec.cts"));
}

#[test]
fn ordinary_paths_are_not_test_locations() {
    assert!(!is_test_location("web/src/Orders.tsx"));
    assert!(!is_test_location("web/src/tests"));
    assert!(!is_test_location("web/src/latest/Orders.tsx"));
    assert!(!is_test_location("web/src/contest.ts"));
    assert!(!is_test_location("web/src/orders.test.css"));
    assert!(!is_test_location("web/src/orders.test.xts"));
    assert!(!is_test_location("web/src/orders.testing.ts"));
}

#[test]
fn view_carries_the_system_map_unchanged() {
    let map = build_page_map();

    let view = build_view(map.clone());

    assert_eq!(view.map, map);
}
