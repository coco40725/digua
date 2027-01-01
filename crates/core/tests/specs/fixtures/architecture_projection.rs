use digua_core::schema::{
    DbAccess, EdgeKind, EntrypointKind, ExternalCall, ExternalCallKind, OutboundRequest,
    ProjectEntry, ProjectStatus, RequestTarget, Snapshot, SourceLocation, Symbol, SymbolKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportInputs, ViewData, build_view_data, compose_report_extensions};

use crate::support;
use crate::support::{build_db_access, build_edge, build_snapshot};

pub const CONTROLLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderController.Update(System.Int32)";

pub const SERVICE_UPDATE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderService.UpdateAsync(System.Int32)";

pub const SERVICE_VALIDATE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Validate(System.Int32)";

pub const SERVICE_AUDIT: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.Audit";

pub const OPTIONS_LIMIT: &str = "cs:Shop.Api:P:Shop.Api.Orders.OrderOptions.Limit";

pub const INTERFACE_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.IOrderRepository.SaveAsync(System.Int32)";

pub const BASE_SAVE: &str = "cs:Shop.Api:M:Shop.Api.Orders.RepositoryBase.SaveAsync(System.Int32)";

pub const REPOSITORY_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.SaveAsync(System.Int32)";

pub const REPOSITORY_LOAD: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.LoadAsync(System.Int32)";

pub const OLD_REPOSITORY_LOAD: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.LoadAsync(System.Int64)";

pub const ORDERS_DB_SET: &str = "cs:Shop.Api:P:Shop.Api.Data.ShopDbContext.Orders";

pub const ORDER_ROUTE: &str = "ts:web/src/App.tsx:route:/orders/:id";

pub const ORDER_FORM: &str = "ts:web/src/orders/OrderForm.tsx:OrderForm";

pub const ORDER_FORM_VALIDATE: &str = "ts:web/src/orders/OrderForm.tsx:validateOrder";

pub const ORDER_SUMMARY: &str = "ts:web/src/orders/OrderSummary.tsx:OrderSummary";

pub const SAVE_ORDER: &str = "ts:web/src/api/orderApi.ts:saveOrder";

pub fn build_located_symbol(id: &str, name: &str, path: &str, kind: SymbolKind) -> Symbol {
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

pub fn build_backend_symbols(load_id: &str) -> Vec<Symbol> {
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

pub fn build_frontend_symbols() -> Vec<Symbol> {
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

pub fn build_external_call(from: &str, service: &str, target: &str) -> ExternalCall {
    ExternalCall {
        from: from.to_owned(),
        service: service.to_owned(),
        kind: ExternalCallKind::Http,
        target: target.to_owned(),
        heuristic: false,
        location: None,
    }
}

pub fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

pub fn build_db_accesses(load_id: &str) -> Vec<DbAccess> {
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

pub fn build_shop(load_id: &str, extra_symbols: Vec<Symbol>, form_hash: &str) -> Snapshot {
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

pub fn build_shop_view() -> ViewData {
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
