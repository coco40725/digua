mod support;

use std::collections::{BTreeMap, BTreeSet};

use digua_core::schema::{
    DbAccess, EdgeKind, EntrypointKind, ExternalCall, ExternalCallKind, OutboundRequest,
    ProjectEntry, ProjectStatus, RequestTarget, Snapshot, SourceLocation, Symbol, SymbolKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{ArchitectureView, SystemUse, SystemUseKind};
use digua_core::view::review::ReviewChangeKind;
use digua_core::view::{
    ReportInputs, ViewData, ViewEdge, ViewEdgeKind, ViewNode, build_view_data,
    compose_report_extensions,
};
use support::{build_db_access, build_edge, build_snapshot};

const CONTROLLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderController.Update(System.Int32)";
const SERVICE_UPDATE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.UpdateAsync(System.Int32)";
const SERVICE_VALIDATE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Validate(System.Int32)";
const SERVICE_AUDIT: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Audit";
const OPTIONS_LIMIT: &str = "cs:Shop.Api:P:Shop.Api.Orders.OrderOptions.Limit";
const INTERFACE_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.IOrderRepository.SaveAsync(System.Int32)";
const BASE_SAVE: &str = "cs:Shop.Api:M:Shop.Api.Orders.RepositoryBase.SaveAsync(System.Int32)";
const REPOSITORY_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.SaveAsync(System.Int32)";
const REPOSITORY_LOAD: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.LoadAsync(System.Int32)";
const OLD_REPOSITORY_LOAD: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.LoadAsync(System.Int64)";
const ORDERS_DB_SET: &str = "cs:Shop.Api:P:Shop.Api.Data.ShopDbContext.Orders";
const ORDER_ROUTE: &str = "ts:web/src/App.tsx:route:/orders/:id";
const ORDER_FORM: &str = "ts:web/src/orders/OrderForm.tsx:OrderForm";
const ORDER_FORM_VALIDATE: &str = "ts:web/src/orders/OrderForm.tsx:validateOrder";
const ORDER_SUMMARY: &str = "ts:web/src/orders/OrderSummary.tsx:OrderSummary";
const SAVE_ORDER: &str = "ts:web/src/api/orderApi.ts:saveOrder";
const CLASS_TARGET_PREFIX: &str = "class:";
const OUTSIDE_TARGET_PREFIXES: [&str; 2] = ["table:", "external:"];

fn build_located_symbol(id: &str, name: &str, path: &str, kind: SymbolKind) -> Symbol {
    Symbol {
        id: id.to_owned(),
        kind,
        name: name.to_owned(),
        location: SourceLocation {
            path: path.to_owned(),
            start_line: 1,
            end_line: 9,
        },
        body_hash: "same".to_owned(),
        entrypoint: None,
        doc: None,
    }
}

fn build_backend_symbols(load_id: &str) -> Vec<Symbol> {
    let method =
        |id: &str, name: &str, path: &str| build_located_symbol(id, name, path, SymbolKind::Method);
    let mut controller = method(
        CONTROLLER,
        "OrderController.Update",
        "api/Orders/OrderController.cs",
    );

    controller.entrypoint =
        support::build_typed_entrypoint(CONTROLLER, "PUT /orders/{id}", EntrypointKind::Http)
            .entrypoint;

    vec![
        controller,
        method(
            SERVICE_UPDATE,
            "OrderService.UpdateAsync",
            "api/Orders/OrderService.cs",
        ),
        method(
            SERVICE_AUDIT,
            "OrderService.Audit",
            "api/Orders/OrderService.cs",
        ),
        method(
            OPTIONS_LIMIT,
            "OrderOptions.Limit",
            "api/Orders/OrderOptions.cs",
        ),
        method(
            INTERFACE_SAVE,
            "IOrderRepository.SaveAsync",
            "api/Orders/IOrderRepository.cs",
        ),
        method(
            BASE_SAVE,
            "RepositoryBase.SaveAsync",
            "api/Orders/RepositoryBase.cs",
        ),
        method(
            REPOSITORY_SAVE,
            "OrderRepository.SaveAsync",
            "api/Orders/OrderRepository.cs",
        ),
        method(
            load_id,
            "OrderRepository.LoadAsync",
            "api/Orders/OrderRepository.cs",
        ),
    ]
}

fn build_frontend_symbols() -> Vec<Symbol> {
    let mut route = build_located_symbol(
        ORDER_ROUTE,
        "route /orders/:id",
        "web/src/App.tsx",
        SymbolKind::Component,
    );

    route.entrypoint =
        support::build_typed_entrypoint(ORDER_ROUTE, "/orders/:id", EntrypointKind::Page)
            .entrypoint;

    vec![
        route,
        build_located_symbol(
            ORDER_FORM,
            "OrderForm",
            "web/src/orders/OrderForm.tsx",
            SymbolKind::Component,
        ),
        build_located_symbol(
            ORDER_FORM_VALIDATE,
            "validateOrder",
            "web/src/orders/OrderForm.tsx",
            SymbolKind::Function,
        ),
        build_located_symbol(
            ORDER_SUMMARY,
            "OrderSummary",
            "web/src/orders/OrderSummary.tsx",
            SymbolKind::Component,
        ),
        build_located_symbol(
            SAVE_ORDER,
            "saveOrder",
            "web/src/api/orderApi.ts",
            SymbolKind::Function,
        ),
    ]
}

fn build_external_call(from: &str, service: &str, target: &str) -> ExternalCall {
    ExternalCall {
        from: from.to_owned(),
        service: service.to_owned(),
        kind: ExternalCallKind::Http,
        target: target.to_owned(),
        heuristic: false,
        location: None,
    }
}

fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

fn build_db_accesses(load_id: &str) -> Vec<DbAccess> {
    let save_access = DbAccess {
        via: Some(ORDERS_DB_SET.to_owned()),
        ..build_db_access(
            REPOSITORY_SAVE,
            "UPDATE shop.orders SET total = @Total WHERE id = @Id",
        )
    };

    vec![
        save_access,
        build_db_access(load_id, "SELECT id, total FROM shop.orders WHERE id = @Id"),
    ]
}

fn build_shop(load_id: &str, extra_symbols: Vec<Symbol>, form_hash: &str) -> Snapshot {
    let mut symbols = build_backend_symbols(load_id);
    let edges = vec![
        build_edge(CONTROLLER, SERVICE_UPDATE, EdgeKind::Calls),
        build_edge(SERVICE_UPDATE, SERVICE_AUDIT, EdgeKind::Calls),
        build_edge(SERVICE_UPDATE, OPTIONS_LIMIT, EdgeKind::References),
        build_edge(SERVICE_UPDATE, INTERFACE_SAVE, EdgeKind::Calls),
        build_edge(SERVICE_UPDATE, load_id, EdgeKind::Calls),
        build_edge(INTERFACE_SAVE, REPOSITORY_SAVE, EdgeKind::Implements),
        build_edge(BASE_SAVE, REPOSITORY_SAVE, EdgeKind::Overrides),
        build_edge(ORDER_ROUTE, ORDER_FORM, EdgeKind::Renders),
        build_edge(ORDER_FORM, ORDER_SUMMARY, EdgeKind::Renders),
        build_edge(ORDER_FORM, ORDER_FORM_VALIDATE, EdgeKind::Calls),
        build_edge(ORDER_FORM, SAVE_ORDER, EdgeKind::Calls),
    ];

    symbols.extend(build_frontend_symbols());
    symbols.extend(extra_symbols);

    if let Some(form) = symbols.iter_mut().find(|symbol| symbol.id == ORDER_FORM) {
        form_hash.clone_into(&mut form.body_hash);
    }

    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![
        build_project("api/Shop.Api.csproj", Some("Shop.Api")),
        build_project("web/tsconfig.json", None),
    ];
    snapshot.db_access = build_db_accesses(load_id);
    snapshot.outbound_requests = vec![OutboundRequest {
        from: SAVE_ORDER.to_owned(),
        target: RequestTarget::Http {
            method: "PUT".to_owned(),
            path: "/orders/*".to_owned(),
        },
        speculative: false,
        evidence: None,
        via: None,
    }];
    snapshot.external_calls = vec![
        build_external_call(
            SERVICE_UPDATE,
            "payments.example.com",
            "POST https://payments.example.com/v1/charges",
        ),
        build_external_call(
            ORDER_FORM,
            "analytics.example.com",
            "POST https://analytics.example.com/events",
        ),
    ];

    snapshot
}

fn build_shop_view() -> ViewData {
    let base = build_shop(OLD_REPOSITORY_LOAD, Vec::new(), "before");
    let added_validate = build_located_symbol(
        SERVICE_VALIDATE,
        "OrderService.Validate",
        "api/Orders/OrderService.cs",
        SymbolKind::Method,
    );
    let mut head = build_shop(REPOSITORY_LOAD, vec![added_validate], "after");

    head.edges.push(build_edge(
        SERVICE_UPDATE,
        SERVICE_VALIDATE,
        EdgeKind::Calls,
    ));

    let report = trace_impact(&base, &head);
    let inputs = ReportInputs {
        traced_symbols: report.traced_symbols(),
        ..ReportInputs::default()
    };
    let extensions = compose_report_extensions(&base, &head, inputs);

    build_view_data(&report, (&base, &head), extensions)
}

fn list_map_uses(architecture: &ArchitectureView) -> BTreeSet<(String, SystemUse)> {
    architecture
        .map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .flat_map(|class| {
            class
                .uses
                .iter()
                .map(|class_use| (class.key.clone(), class_use.clone()))
        })
        .collect()
}

fn list_class_keys(architecture: &ArchitectureView) -> BTreeSet<String> {
    architecture
        .map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .map(|class| class.key.clone())
        .collect()
}

fn classify_use_kind(kind: ViewEdgeKind) -> SystemUseKind {
    match kind {
        ViewEdgeKind::Calls | ViewEdgeKind::Renders | ViewEdgeKind::External => {
            SystemUseKind::Calls
        }
        ViewEdgeKind::References => SystemUseKind::References,
        ViewEdgeKind::Implements => SystemUseKind::Implements,
        ViewEdgeKind::Overrides => SystemUseKind::Overrides,
        ViewEdgeKind::Requests => SystemUseKind::Requests,
        ViewEdgeKind::Reads => SystemUseKind::Reads,
        ViewEdgeKind::Writes => SystemUseKind::Writes,
        ViewEdgeKind::Maps => SystemUseKind::Maps,
    }
}

fn map_edge_use(
    edge: &ViewEdge,
    (from, to): (&ViewNode, &ViewNode),
    class_keys: &BTreeSet<String>,
) -> Option<(String, SystemUse)> {
    let kind = classify_use_kind(edge.kind);
    let member = Some(from.member.clone());

    if class_keys.contains(&to.card) {
        let is_same_member = from.card == to.card && from.member == to.member;

        return (!is_same_member).then(|| {
            let target = format!("{CLASS_TARGET_PREFIX}{}", to.card);
            let target_member = Some(to.member.clone());

            (
                from.card.clone(),
                SystemUse {
                    target,
                    kind,
                    member,
                    target_member,
                    registration: None,
                    structural: false,
                },
            )
        });
    }

    let is_outside = OUTSIDE_TARGET_PREFIXES
        .iter()
        .any(|prefix| edge.to.starts_with(prefix));

    is_outside.then(|| {
        let target = edge.to.clone();

        (
            from.card.clone(),
            SystemUse {
                target,
                kind,
                member,
                target_member: None,
                registration: None,
                structural: false,
            },
        )
    })
}

fn map_head_edges(view: &ViewData, class_keys: &BTreeSet<String>) -> BTreeSet<(String, SystemUse)> {
    let nodes_by_id: BTreeMap<&str, &ViewNode> = view
        .nodes
        .iter()
        .map(|node| (node.id.as_str(), node))
        .collect();

    view.edges
        .iter()
        .filter(|edge| !edge.from_base)
        .filter_map(|edge| {
            let from = nodes_by_id.get(edge.from.as_str()).copied()?;
            let to = nodes_by_id.get(edge.to.as_str()).copied()?;

            class_keys.contains(&from.card).then_some(())?;

            map_edge_use(edge, (from, to), class_keys)
        })
        .collect()
}

#[test]
fn shop_fixture_covers_every_edge_kind_the_map_projects() {
    let view = build_shop_view();
    let head_edge_kinds: BTreeSet<ViewEdgeKind> = view
        .edges
        .iter()
        .filter(|edge| !edge.from_base)
        .map(|edge| edge.kind)
        .collect();

    assert_eq!(
        head_edge_kinds,
        BTreeSet::from([
            ViewEdgeKind::Calls,
            ViewEdgeKind::References,
            ViewEdgeKind::Implements,
            ViewEdgeKind::Overrides,
            ViewEdgeKind::Renders,
            ViewEdgeKind::Requests,
            ViewEdgeKind::Reads,
            ViewEdgeKind::Writes,
            ViewEdgeKind::Maps,
            ViewEdgeKind::External,
        ])
    );
}

#[test]
fn map_uses_are_exactly_the_head_edges_projected_onto_class_members() {
    let view = build_shop_view();
    let architecture = view.architecture.as_ref().unwrap();
    let class_keys = list_class_keys(architecture);

    assert_eq!(
        list_map_uses(architecture),
        map_head_edges(&view, &class_keys)
    );
}

fn build_member_changes(
    changed_members: &[(&str, &str, ReviewChangeKind)],
) -> BTreeMap<String, BTreeMap<String, ReviewChangeKind>> {
    let mut member_changes: BTreeMap<String, BTreeMap<String, ReviewChangeKind>> = BTreeMap::new();

    for (class_key, member, kind) in changed_members {
        member_changes
            .entry((*class_key).to_owned())
            .or_default()
            .insert((*member).to_owned(), *kind);
    }

    member_changes
}

#[test]
fn class_members_carry_the_kind_of_their_change() {
    let view = build_shop_view();
    let architecture = view.architecture.as_ref().unwrap();
    let expected = build_member_changes(&[
        (
            "cs:Shop.Api.Orders.OrderRepository",
            "LoadAsync",
            ReviewChangeKind::Signature,
        ),
        (
            "cs:Shop.Api.Orders.OrderService",
            "Validate",
            ReviewChangeKind::Added,
        ),
        (
            "ts:web/src/orders/OrderForm.tsx",
            "OrderForm",
            ReviewChangeKind::Body,
        ),
    ]);

    assert_eq!(architecture.member_changes, expected);
}
