mod support;

use digua_core::schema::{
    DbAccess, Edge, EdgeKind, EntrypointKind, Evidence, ExternalCall, ExternalCallKind,
    OutboundRequest, ProjectEntry, ProjectStatus, RequestTarget, SchemaTable, SchemaTableSource,
    Snapshot, SourceLocation, Symbol, SymbolDoc, SymbolKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{SystemClass, SystemMap, SystemUse, SystemUseKind};
use digua_core::view::{
    ReportExtensions, ReportInputs, build_view_data, compose_report_extensions,
};
use support::{build_db_access, build_edge, build_snapshot, build_typed_entrypoint};

const CONTROLLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderController.Update(System.Int32)";
const SERVICE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.UpdateAsync(System.Int32)";
const INTERFACE_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.IOrderRepository.SaveAsync(System.Int32)";
const REPOSITORY_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.SaveAsync(System.Int32)";
const SAVE_ORDER: &str = "ts:web/src/api/orderApi.ts:saveOrder";
const ORDER_FORM: &str = "ts:web/src/orders/OrderForm.tsx:OrderForm";
const ORDER_ROUTE: &str = "ts:web/src/App.tsx:route:/orders/:id";

fn build_located_symbol(id: &str, name: &str, path: &str, lines: (u32, u32)) -> Symbol {
    Symbol {
        id: id.to_owned(),
        kind: SymbolKind::Method,
        name: name.to_owned(),
        location: SourceLocation {
            path: path.to_owned(),
            start_line: lines.0,
            end_line: lines.1,
        },
        body_hash: "same".to_owned(),
        entrypoint: None,
        doc: None,
    }
}

fn build_doc(summary: &str, signature: &str) -> SymbolDoc {
    SymbolDoc {
        summary: Some(summary.to_owned()),
        signature: Some(signature.to_owned()),
        params: Vec::new(),
        returns: None,
    }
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

fn build_request(from: &str, method: &str, path: &str) -> OutboundRequest {
    OutboundRequest {
        from: from.to_owned(),
        target: RequestTarget::Http {
            method: method.to_owned(),
            path: path.to_owned(),
        },
        speculative: false,
        evidence: None,
        via: None,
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

fn build_shop_snapshot() -> Snapshot {
    let controller = Symbol {
        doc: Some(build_doc("更新訂單。", "public Task Update(int id)")),
        entrypoint: build_typed_entrypoint(CONTROLLER, "PUT /orders/{id}", EntrypointKind::Http)
            .entrypoint,
        ..build_located_symbol(
            CONTROLLER,
            "OrderController.Update",
            "api/Orders/OrderController.cs",
            (10, 12),
        )
    };
    let symbols = vec![
        controller,
        build_located_symbol(
            SERVICE,
            "OrderService.UpdateAsync",
            "api/Orders/OrderService.cs",
            (5, 9),
        ),
        build_located_symbol(
            REPOSITORY_SAVE,
            "OrderRepository.SaveAsync",
            "api/Orders/OrderRepository.cs",
            (20, 25),
        ),
        Symbol {
            kind: SymbolKind::Function,
            doc: Some(build_doc(
                "存訂單。",
                "export function saveOrder(id: number)",
            )),
            ..build_located_symbol(SAVE_ORDER, "saveOrder", "web/src/api/orderApi.ts", (3, 5))
        },
        Symbol {
            kind: SymbolKind::Component,
            ..build_located_symbol(
                ORDER_FORM,
                "OrderForm",
                "web/src/orders/OrderForm.tsx",
                (7, 18),
            )
        },
        Symbol {
            kind: SymbolKind::Component,
            entrypoint: build_typed_entrypoint(ORDER_ROUTE, "/orders/:id", EntrypointKind::Page)
                .entrypoint,
            ..build_located_symbol(ORDER_ROUTE, "route /orders/:id", "web/src/App.tsx", (4, 4))
        },
    ];
    let edges = vec![
        build_edge(CONTROLLER, SERVICE, EdgeKind::Calls),
        build_edge(SERVICE, INTERFACE_SAVE, EdgeKind::Calls),
        build_edge(INTERFACE_SAVE, REPOSITORY_SAVE, EdgeKind::Implements),
        build_edge(ORDER_FORM, SAVE_ORDER, EdgeKind::Calls),
        build_edge(ORDER_ROUTE, ORDER_FORM, EdgeKind::Renders),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.projects = vec![
        build_project("api/Shop.Api.csproj", Some("Shop.Api")),
        build_project("web/tsconfig.json", None),
    ];
    snapshot.db_access = vec![build_db_access(
        REPOSITORY_SAVE,
        "UPDATE shop.orders SET total = @Total WHERE id = @Id",
    )];
    snapshot.outbound_requests = vec![build_request(SAVE_ORDER, "PUT", "/orders/*")];
    snapshot.external_calls = vec![
        build_external_call(
            SAVE_ORDER,
            "api.shop.example",
            "PUT https://api.shop.example/orders/*",
        ),
        build_external_call(
            SERVICE,
            "payments.example.com",
            "POST https://payments.example.com/v1/charges",
        ),
    ];

    snapshot
}

fn compose_system_map(snapshot: &Snapshot) -> Option<SystemMap> {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, build_inputs());
    let view = build_view_data(&report, (snapshot, snapshot), extensions);

    view.architecture.map(|architecture| architecture.map)
}

fn build_inputs() -> ReportInputs {
    let traced_symbols = [
        CONTROLLER,
        SERVICE,
        INTERFACE_SAVE,
        REPOSITORY_SAVE,
        SAVE_ORDER,
        ORDER_FORM,
        ORDER_ROUTE,
    ];

    ReportInputs {
        traced_symbols: traced_symbols.map(str::to_owned).into(),
        ..ReportInputs::default()
    }
}

#[test]
fn external_call_for_a_request_that_reaches_our_backend_is_dropped() {
    let snapshot = build_shop_snapshot();
    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());
    let services: Vec<&str> = extensions
        .external_calls
        .iter()
        .map(|call| call.service.as_str())
        .collect();

    assert_eq!(services, ["payments.example.com"]);
}

#[test]
fn external_call_whose_request_matches_no_backend_entry_is_kept() {
    let mut snapshot = build_shop_snapshot();

    snapshot.outbound_requests = vec![build_request(SAVE_ORDER, "PUT", "/carts/*")];
    snapshot.external_calls[0].target = "PUT https://api.shop.example/carts/*".to_owned();

    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());

    assert_eq!(extensions.external_calls.len(), 2);
}

#[test]
fn docs_are_keyed_by_symbol_id() {
    let snapshot = build_shop_snapshot();
    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());
    let documented: Vec<&str> = extensions.docs.keys().map(String::as_str).collect();

    assert_eq!(documented, [CONTROLLER, SAVE_ORDER]);
}

#[test]
fn column_access_lists_the_columns_each_method_touches() {
    let snapshot = build_shop_snapshot();
    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());

    insta::assert_json_snapshot!(extensions.column_access);
}

#[test]
fn source_url_template_is_passed_through_only_when_given() {
    let snapshot = build_shop_snapshot();
    let template = "https://gitlab.example.com/shop/-/blob/{revision}/{path}#L{line}";
    let without_template = compose_report_extensions(&snapshot, &snapshot, build_inputs());
    let with_template = compose_report_extensions(
        &snapshot,
        &snapshot,
        ReportInputs {
            source_url: Some(template.to_owned()),
            ..build_inputs()
        },
    );

    assert_eq!(without_template.source_url, None);
    assert_eq!(with_template.source_url.as_deref(), Some(template));
}

#[test]
fn system_map_groups_classes_by_namespace_and_frontend_folder() {
    let snapshot = build_shop_snapshot();

    insta::assert_json_snapshot!(compose_system_map(&snapshot));
}

const ORDER_GATE: &str = "ts:web/src/orders/OrderGate.tsx:OrderGate";

#[test]
fn page_entrypoint_lists_every_component_the_route_renders() {
    let mut snapshot = build_shop_snapshot();

    snapshot.symbols.push(Symbol {
        kind: SymbolKind::Component,
        ..build_located_symbol(
            ORDER_GATE,
            "OrderGate",
            "web/src/orders/OrderGate.tsx",
            (1, 9),
        )
    });
    snapshot
        .edges
        .push(build_edge(ORDER_ROUTE, ORDER_GATE, EdgeKind::Renders));

    let system_map = compose_system_map(&snapshot).unwrap();
    let page = system_map
        .entrypoints
        .iter()
        .find(|entry| entry.label == "/orders/:id")
        .unwrap();
    let rendered: Vec<&str> = page
        .renders
        .iter()
        .map(|member| member.member.as_str())
        .collect();

    assert_eq!(rendered, ["OrderForm", "OrderGate"]);
}

const ORDER_FORM_VALIDATE: &str = "ts:web/src/orders/OrderForm.tsx:validateOrder";

#[test]
fn system_map_keeps_calls_between_members_of_the_same_file() {
    let mut snapshot = build_shop_snapshot();

    snapshot.symbols.push(build_located_symbol(
        ORDER_FORM_VALIDATE,
        "validateOrder",
        "web/src/orders/OrderForm.tsx",
        (20, 24),
    ));
    snapshot
        .edges
        .push(build_edge(ORDER_FORM, ORDER_FORM_VALIDATE, EdgeKind::Calls));

    let system_map = compose_system_map(&snapshot).unwrap();
    let form = system_map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "ts:web/src/orders/OrderForm.tsx")
        .unwrap();

    assert!(form.uses.iter().any(|class_use| {
        class_use.member.as_deref() == Some("OrderForm")
            && class_use.target_member.as_deref() == Some("validateOrder")
    }));
}

#[test]
fn system_map_uses_name_the_calling_member_and_the_called_member() {
    let snapshot = build_shop_snapshot();
    let system_map = compose_system_map(&snapshot).unwrap();
    let service_class = system_map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "cs:Shop.Api.Orders.OrderService")
        .unwrap();

    assert_eq!(
        service_class.uses,
        [
            SystemUse {
                target: "class:cs:Shop.Api.Orders.IOrderRepository".to_owned(),
                kind: SystemUseKind::Calls,
                member: Some("UpdateAsync".to_owned()),
                target_member: Some("SaveAsync".to_owned()),
                registration: None,
                structural: false,
            },
            SystemUse {
                target: "external:payments.example.com".to_owned(),
                kind: SystemUseKind::Calls,
                member: Some("UpdateAsync".to_owned()),
                target_member: None,
                registration: None,
                structural: false,
            },
        ]
    );
}

#[test]
fn system_map_keeps_interface_dispatch_apart_from_calls() {
    let snapshot = build_shop_snapshot();
    let system_map = compose_system_map(&snapshot).unwrap();
    let interface_class = system_map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "cs:Shop.Api.Orders.IOrderRepository")
        .unwrap();

    assert_eq!(
        interface_class.uses,
        [SystemUse {
            target: "class:cs:Shop.Api.Orders.OrderRepository".to_owned(),
            kind: SystemUseKind::Implements,
            member: Some("SaveAsync".to_owned()),
            target_member: Some("SaveAsync".to_owned()),
            registration: None,
            structural: false,
        }]
    );
}

const ORDER_SERVICE_DIFF: &str =
    "diff --git a/api/Orders/OrderService.cs b/api/Orders/OrderService.cs
index 1111111..2222222 100644
--- a/api/Orders/OrderService.cs
+++ b/api/Orders/OrderService.cs
@@ -1,11 +1,12 @@
 public sealed class OrderService
 {
     public void Other()
     {
-        Log(1);
+        Log(2);
     }
     public Task UpdateAsync(int id)
     {
-        return repository.SaveAsync(id);
+        Validate(id);
+        return repository.SaveAsync(id);
     }
 }
";

#[test]
fn diff_of_a_changed_symbol_keeps_only_its_own_lines() {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();
    let service = head
        .symbols
        .iter_mut()
        .find(|symbol| symbol.id == SERVICE)
        .unwrap();

    service.body_hash = "changed".to_owned();
    service.location.start_line = 7;
    service.location.end_line = 11;

    let extensions = compose_report_extensions(
        &base,
        &head,
        ReportInputs {
            repository_diff: ORDER_SERVICE_DIFF.to_owned(),
            ..build_inputs()
        },
    );

    assert_eq!(
        extensions.diffs.get(SERVICE).map(String::as_str),
        Some(
            "@@ -7,4 +7,5 @@\n     public Task UpdateAsync(int id)\n     {\n-        return repository.SaveAsync(id);\n+        Validate(id);\n+        return repository.SaveAsync(id);\n     }"
        )
    );
    assert_eq!(extensions.diffs.len(), 1);
}

const VALIDATE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Validate(System.Int32)";
const AUDIT: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderAudit.Write(System.Int32)";

fn build_touched_edge(to: &str, touch_lines: &[u32]) -> Edge {
    Edge {
        evidence: Some(Evidence {
            path: "api/Orders/OrderService.cs".to_owned(),
            line: touch_lines[0],
            touch_lines: touch_lines.to_vec(),
        }),
        ..build_edge(SERVICE, to, EdgeKind::Calls)
    }
}

fn compose_service_change(touched_edges: Vec<Edge>) -> ReportExtensions {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();

    for service in head
        .symbols
        .iter_mut()
        .filter(|symbol| symbol.id == SERVICE)
    {
        "changed".clone_into(&mut service.body_hash);
        service.location.start_line = 7;
        service.location.end_line = 11;
    }

    head.edges.retain(|edge| edge.from != SERVICE);
    head.edges.extend(touched_edges);

    compose_report_extensions(
        &base,
        &head,
        ReportInputs {
            repository_diff: ORDER_SERVICE_DIFF.to_owned(),
            ..build_inputs()
        },
    )
}

#[test]
fn change_reach_keeps_only_calls_whose_lines_the_diff_touches() {
    let extensions = compose_service_change(vec![
        build_touched_edge(VALIDATE, &[9]),
        build_touched_edge(INTERFACE_SAVE, &[10]),
        build_touched_edge(AUDIT, &[7]),
    ]);

    assert_eq!(
        extensions.change_reach.get(SERVICE),
        Some(&vec![INTERFACE_SAVE.to_owned(), VALIDATE.to_owned()])
    );
}

#[test]
fn change_reach_is_unknown_when_the_edges_carry_no_touch_lines() {
    let extensions = compose_service_change(vec![build_edge(SERVICE, AUDIT, EdgeKind::Calls)]);

    assert_eq!(extensions.change_reach.get(SERVICE), None);
}

#[test]
fn diff_of_a_removed_symbol_is_cut_by_its_old_lines() {
    let base = build_shop_snapshot();
    let head = build_shop_snapshot();
    let removed_id = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Other";
    let mut base_with_other = base.clone();

    base_with_other.symbols.push(build_located_symbol(
        removed_id,
        "OrderService.Other",
        "api/Orders/OrderService.cs",
        (3, 6),
    ));

    let extensions = compose_report_extensions(
        &base_with_other,
        &head,
        ReportInputs {
            repository_diff: ORDER_SERVICE_DIFF.to_owned(),
            ..build_inputs()
        },
    );

    assert_eq!(
        extensions.diffs.get(removed_id).map(String::as_str),
        Some(
            "@@ -3,4 +3,4 @@\n     public void Other()\n     {\n-        Log(1);\n+        Log(2);\n     }"
        )
    );
}

#[test]
fn external_call_from_another_symbol_is_kept_even_if_its_path_matches_a_request() {
    let mut snapshot = build_shop_snapshot();

    snapshot.external_calls[0].from = ORDER_FORM.to_owned();

    let extensions = compose_report_extensions(&snapshot, &snapshot, build_inputs());

    assert_eq!(extensions.external_calls.len(), 2);
}

#[test]
fn removed_symbol_below_an_earlier_change_uses_old_line_numbers() {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();
    let mut base_with_service = base.clone();
    let service = base_with_service
        .symbols
        .iter_mut()
        .find(|symbol| symbol.id == SERVICE)
        .unwrap();

    service.location.start_line = 7;
    service.location.end_line = 10;
    head.symbols.retain(|symbol| symbol.id != SERVICE);

    let extensions = compose_report_extensions(
        &base_with_service,
        &head,
        ReportInputs {
            repository_diff: ORDER_SERVICE_DIFF.to_owned(),
            ..build_inputs()
        },
    );

    assert_eq!(
        extensions.diffs.get(SERVICE).map(String::as_str),
        Some(
            "@@ -7,4 +7,5 @@\n     public Task UpdateAsync(int id)\n     {\n-        return repository.SaveAsync(id);\n+        Validate(id);\n+        return repository.SaveAsync(id);\n     }"
        )
    );
}

#[test]
fn database_kinds_of_the_head_are_listed_once_each() {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();

    head.database_kinds = ["sql-server", "mysql", "mysql"].map(str::to_owned).into();

    let extensions = compose_report_extensions(&base, &head, build_inputs());

    assert_eq!(extensions.database_kinds, ["mysql", "sql-server"]);
}

#[test]
fn database_kinds_only_in_the_base_are_not_reported() {
    let mut base = build_shop_snapshot();
    let head = build_shop_snapshot();

    base.database_kinds = vec!["mysql".to_owned()];

    let extensions = compose_report_extensions(&base, &head, build_inputs());

    assert_eq!(extensions.database_kinds, Vec::<String>::new());
}

const ORDERS_DB_SET: &str = "cs:Shop.Api:P:Shop.Api.Data.ShopDbContext.Orders";

fn find_system_class(snapshot: &Snapshot, class_key: &str) -> Option<SystemClass> {
    compose_system_map(snapshot)?
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == class_key)
        .cloned()
}

#[test]
fn ef_core_access_goes_through_the_db_set_and_the_db_set_maps_to_the_table() {
    let mut snapshot = build_shop_snapshot();

    snapshot.db_access[0].via = Some(ORDERS_DB_SET.to_owned());

    let repository = find_system_class(&snapshot, "cs:Shop.Api.Orders.OrderRepository").unwrap();
    let db_context = find_system_class(&snapshot, "cs:Shop.Api.Data.ShopDbContext").unwrap();

    assert_eq!(
        repository.uses,
        [SystemUse {
            target: "class:cs:Shop.Api.Data.ShopDbContext".to_owned(),
            kind: SystemUseKind::Writes,
            member: Some("SaveAsync".to_owned()),
            target_member: Some("Orders".to_owned()),
            registration: None,
            structural: false,
        }]
    );
    assert_eq!(
        db_context.uses,
        [SystemUse {
            target: "table:shop.orders".to_owned(),
            kind: SystemUseKind::Maps,
            member: Some("Orders".to_owned()),
            target_member: None,
            registration: None,
            structural: false,
        }]
    );
}

#[test]
fn hand_written_sql_reaches_the_table_directly() {
    let snapshot = build_shop_snapshot();
    let repository = find_system_class(&snapshot, "cs:Shop.Api.Orders.OrderRepository").unwrap();

    assert_eq!(
        repository.uses,
        [SystemUse {
            target: "table:shop.orders".to_owned(),
            kind: SystemUseKind::Writes,
            member: Some("SaveAsync".to_owned()),
            target_member: None,
            registration: None,
            structural: false,
        }]
    );
}

fn build_schema_table(name: &str) -> SchemaTable {
    SchemaTable {
        name: name.to_owned(),
        source: SchemaTableSource::EfCore,
        source_path: "api/Data/ShopDbContext.cs".to_owned(),
        columns: Vec::new(),
        indexes: Vec::new(),
        foreign_keys: Vec::new(),
    }
}

fn compose_database_report(
    database_kinds: &[&str],
    sql_database: Option<&str>,
) -> ReportExtensions {
    let mut snapshot = build_shop_snapshot();

    snapshot.database_kinds = database_kinds
        .iter()
        .map(|kind| (*kind).to_owned())
        .collect();
    snapshot.db_access.push(DbAccess {
        database: sql_database.map(str::to_owned),
        held_by: Vec::new(),
        ..build_db_access(REPOSITORY_SAVE, "SELECT name FROM dbo.legacy_customers")
    });

    let inputs = ReportInputs {
        schema_tables: vec![
            build_schema_table("shop.orders"),
            build_schema_table("shop.items"),
        ],
        ..build_inputs()
    };

    compose_report_extensions(&snapshot, &snapshot, inputs)
}

#[test]
fn table_sent_hand_written_sql_takes_the_database_of_its_connection() {
    let extensions = compose_database_report(&["mysql"], Some("sql-server"));

    assert_eq!(
        extensions
            .table_databases
            .get("dbo.legacy_customers")
            .map(String::as_str),
        Some("sql-server")
    );
}

#[test]
fn mapped_table_takes_the_only_ef_core_provider() {
    let extensions = compose_database_report(&["mysql"], None);

    assert_eq!(
        extensions
            .table_databases
            .get("shop.items")
            .map(String::as_str),
        Some("mysql")
    );
    assert_eq!(extensions.table_databases.get("dbo.legacy_customers"), None);
}

#[test]
fn mapped_table_is_left_out_when_two_providers_could_hold_it() {
    let extensions = compose_database_report(&["mysql", "postgresql"], None);

    assert_eq!(extensions.table_databases.get("shop.items"), None);
}
