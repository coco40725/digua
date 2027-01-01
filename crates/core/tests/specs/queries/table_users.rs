//! 功能：用指令查報告
//! 規則：查一張資料表，列出誰讀寫它、怎麼寫、從哪些入口走得到

use digua_core::graph::CodeGraph;
use digua_core::query::list_table_users;
use digua_core::trace::sql::SqlOperation;

use crate::fixtures::query::{ORDER_SAVE, ORDERS_DB_SET, build_shop};
use crate::support::build_db_access;

/// 查 ORDERS，`InvoiceService.Load` 是讀取、從排程 Nightly 來；`OrderRepository.Save` 是更新，寫出經過哪個 `DbSet`、從哪支 API 和頁面來
#[test]
fn table_users_say_how_they_reach_the_table_and_which_entrypoints_they_serve() {
    let graph = CodeGraph::new(&build_shop());
    let users: Vec<TableUserView> = list_table_users(&graph, "ORDERS")
        .into_iter()
        .map(|user| {
            let routes = user
                .entrypoints
                .iter()
                .map(|entrypoint| entrypoint.route.clone())
                .collect();

            (user.symbol.name, user.operations, user.via, routes)
        })
        .collect();

    assert_eq!(
        users,
        [
            (
                "InvoiceService.Load".to_owned(),
                vec![SqlOperation::Select],
                None,
                vec!["Nightly".to_owned()],
            ),
            (
                "OrderRepository.Save".to_owned(),
                vec![SqlOperation::Update],
                Some(ORDERS_DB_SET.to_owned()),
                vec!["PUT /orders/{id}".to_owned(), "/orders/:id/edit".to_owned()],
            ),
        ]
    );
}

/// 程式寫 `shop.orders`，查 orders 或 `shop.orders` 都找得到，查 `audit.orders` 找不到
#[test]
fn table_name_without_schema_matches_a_schema_qualified_table() {
    let mut shop = build_shop();

    shop.db_access = vec![build_db_access(
        ORDER_SAVE,
        "UPDATE shop.orders SET total = 1",
    )];

    let graph = CodeGraph::new(&shop);
    let bare: Vec<String> = list_table_users(&graph, "orders")
        .into_iter()
        .map(|user| user.symbol.id)
        .collect();
    let qualified = list_table_users(&graph, "shop.orders").len();
    let other_schema = list_table_users(&graph, "audit.orders").len();

    assert_eq!(bare, [ORDER_SAVE]);
    assert_eq!((qualified, other_schema), (1, 0));
}

type TableUserView = (String, Vec<SqlOperation>, Option<String>, Vec<String>);
