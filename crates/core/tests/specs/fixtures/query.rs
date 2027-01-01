use digua_core::schema::{DbAccess, EdgeKind, EntrypointKind, Snapshot, Symbol};

use crate::support::{
    build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint,
};

pub const PAGE_ROUTE: &str = "ts:web/App.tsx:route:/orders/:id/edit";

pub const EDIT_PAGE: &str = "ts:web/EditPage.tsx:EditPage";

pub const UPDATE_API: &str = "cs:Api:M:Shop.OrderController.Update(System.Int32)";

pub const ORDER_LOAD: &str = "cs:Api:M:Shop.OrderService.Load(System.Int32)";

pub const INVOICE_LOAD: &str = "cs:Api:M:Shop.InvoiceService.Load";

pub const ORDER_SAVE: &str = "cs:Api:M:Shop.OrderRepository.Save";

pub const ORDER_LOAD_ALL: &str = "cs:Api:M:Shop.OrderService.LoadAll";

pub const NIGHTLY_JOB: &str = "cs:Api:M:Shop.Nightly.Run";

pub const ORDERS_DB_SET: &str = "cs:Api:P:Shop.ShopDbContext.Orders";

pub fn build_named(id: &str, name: &str) -> Symbol {
    Symbol {
        name: name.to_owned(),
        ..build_symbol(id, "same")
    }
}

pub fn build_shop() -> Snapshot {
    let symbols = vec![
        build_typed_entrypoint(PAGE_ROUTE, "/orders/:id/edit", EntrypointKind::Page),
        build_named(EDIT_PAGE, "EditPage"),
        Symbol {
            name: "OrderController.Update".to_owned(),
            ..build_typed_entrypoint(UPDATE_API, "PUT /orders/{id}", EntrypointKind::Http)
        },
        build_named(ORDER_LOAD, "OrderService.Load"),
        build_named(INVOICE_LOAD, "InvoiceService.Load"),
        build_named(ORDER_SAVE, "OrderRepository.Save"),
        build_named(ORDER_LOAD_ALL, "OrderService.LoadAll"),
        Symbol {
            name: "Nightly.Run".to_owned(),
            ..build_typed_entrypoint(NIGHTLY_JOB, "Nightly", EntrypointKind::Job)
        },
    ];
    let edges = vec![
        build_edge(PAGE_ROUTE, EDIT_PAGE, EdgeKind::Renders),
        build_edge(EDIT_PAGE, UPDATE_API, EdgeKind::Requests),
        build_edge(UPDATE_API, ORDER_LOAD, EdgeKind::Calls),
        build_edge(ORDER_LOAD, ORDER_SAVE, EdgeKind::Calls),
        build_edge(NIGHTLY_JOB, INVOICE_LOAD, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.db_access = vec![
        DbAccess {
            via: Some(ORDERS_DB_SET.to_owned()),
            ..build_db_access(ORDER_SAVE, "UPDATE orders SET total = 1")
        },
        build_db_access(INVOICE_LOAD, "SELECT id FROM orders"),
    ];

    snapshot
}
