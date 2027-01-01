use std::collections::{BTreeMap, BTreeSet};

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::{
    ArchitectureView, CallMap, CatalogRoute, HeldStatements, SystemClass, SystemEntrypoint,
    SystemMap, SystemModule, SystemProject, SystemRegion, SystemUse, SystemUseKind,
    build_architecture_view,
};

pub fn build_class(key: &str, path: &str, uses: Vec<SystemUse>) -> SystemClass {
    SystemClass {
        key: key.to_owned(),
        name: key.rsplit(['.', '/']).next().unwrap_or(key).to_owned(),
        path: path.to_owned(),
        kind: None,
        members: Vec::new(),
        uses,
        member_signatures: BTreeMap::new(),
        member_summaries: BTreeMap::new(),
    }
}

pub fn build_file(path: &str) -> SystemClass {
    build_class(&format!("ts:{path}"), path, Vec::new())
}

pub fn build_type(name: &str) -> SystemClass {
    build_class(&format!("cs:{name}"), &format!("{name}.cs"), Vec::new())
}

pub fn build_use(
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
        registration: None,
        structural: false,
    }
}

pub fn build_lineage_use(target: &str, kind: SystemUseKind) -> SystemUse {
    SystemUse {
        target: target.to_owned(),
        kind,
        member: None,
        target_member: None,
        registration: None,
        structural: false,
    }
}

pub fn build_module(name: &str, classes: Vec<SystemClass>) -> SystemModule {
    SystemModule {
        name: name.to_owned(),
        classes,
    }
}

pub fn build_project(
    name: &str,
    region: SystemRegion,
    modules: Vec<SystemModule>,
) -> SystemProject {
    SystemProject {
        name: name.to_owned(),
        path: format!("{name}/project"),
        region,
        modules,
    }
}

pub fn build_entry(
    kind: EntrypointKind,
    label: &str,
    class: &str,
    member: &str,
) -> SystemEntrypoint {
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
        registration: None,
    }
}

pub fn build_map(projects: Vec<SystemProject>, entrypoints: Vec<SystemEntrypoint>) -> SystemMap {
    SystemMap {
        projects,
        entrypoints,
    }
}

pub fn build_backend_map(
    classes: Vec<SystemClass>,
    entrypoints: Vec<SystemEntrypoint>,
) -> SystemMap {
    let module = build_module("Shop", classes);
    let project = build_project("Shop", SystemRegion::Backend, vec![module]);

    build_map(vec![project], entrypoints)
}

pub fn build_view(map: SystemMap) -> ArchitectureView {
    let call_map = CallMap::new(
        map.clone(),
        BTreeMap::new(),
        BTreeSet::new(),
        HeldStatements::default(),
    );

    build_architecture_view(map, &call_map, (&[], &BTreeMap::new()))
}

pub fn describe_route_names(route: &CatalogRoute) -> Vec<String> {
    route
        .paths
        .iter()
        .map(|path| {
            let names: Vec<&str> = path.hops.iter().map(|hop| hop.name.as_str()).collect();

            names.join(" > ")
        })
        .collect()
}

pub fn build_page_map() -> SystemMap {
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

pub fn find_catalog_routes(view: &ArchitectureView, label: &str) -> Vec<CatalogRoute> {
    let entry = view.catalog.iter().find(|entry| entry.label == label);

    entry.map_or_else(Vec::new, |entry| entry.routes.clone())
}
