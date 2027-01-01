use digua_core::schema::{
    EdgeKind, EntrypointKind, ExternalCall, ExternalCallKind, OutboundRequest, ProjectEntry,
    ProjectStatus, RequestTarget, Snapshot, SourceLocation, Symbol, SymbolDoc, SymbolKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::architecture::SystemMap;
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};

use crate::support::{build_db_access, build_edge, build_snapshot, build_typed_entrypoint};

pub const CONTROLLER: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderController.Update(System.Int32)";

pub const SERVICE: &str = "cs:Shop.Api:M:Shop.Api.Orders.OrderService.UpdateAsync(System.Int32)";

pub const INTERFACE_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.IOrderRepository.SaveAsync(System.Int32)";

pub const REPOSITORY_SAVE: &str =
    "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.SaveAsync(System.Int32)";

pub const SAVE_ORDER: &str = "ts:web/src/api/orderApi.ts:saveOrder";

pub const ORDER_FORM: &str = "ts:web/src/orders/OrderForm.tsx:OrderForm";

pub const ORDER_ROUTE: &str = "ts:web/src/App.tsx:route:/orders/:id";

pub fn build_located_symbol(id: &str, name: &str, path: &str, lines: (u32, u32)) -> Symbol {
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

pub fn build_doc(summary: &str, signature: &str) -> SymbolDoc {
    SymbolDoc {
        summary: Some(summary.to_owned()),
        signature: Some(signature.to_owned()),
        params: Vec::new(),
        returns: None,
    }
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

pub fn build_request(from: &str, method: &str, path: &str) -> OutboundRequest {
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

pub fn build_project(path: &str, assembly: Option<&str>) -> ProjectEntry {
    ProjectEntry {
        path: path.to_owned(),
        assembly: assembly.map(str::to_owned),
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }
}

pub fn build_shop_snapshot() -> Snapshot {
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

pub fn compose_system_map(snapshot: &Snapshot) -> Option<SystemMap> {
    let report = trace_impact(snapshot, snapshot);
    let extensions = compose_report_extensions(snapshot, snapshot, build_inputs());
    let view = build_view_data(&report, (snapshot, snapshot), extensions);

    view.architecture.map(|architecture| architecture.map)
}

pub fn build_inputs() -> ReportInputs {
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

pub const ORDER_SERVICE_DIFF: &str =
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

pub const ORDERS_DB_SET: &str = "cs:Shop.Api:P:Shop.Api.Data.ShopDbContext.Orders";
