mod support;

use digua_core::graph::CodeGraph;
use digua_core::query::{
    NoteTarget, RouteAnswer, TargetLookup, describe_symbol, find_route, find_symbols,
    list_table_users, resolve_note_target,
};
use digua_core::schema::{DbAccess, EdgeKind, EntrypointKind, Snapshot, Symbol};
use digua_core::trace::sql::SqlOperation;
use digua_core::trace::trace_symbol_reach;
use support::{build_db_access, build_edge, build_snapshot, build_symbol, build_typed_entrypoint};

const PAGE_ROUTE: &str = "ts:web/App.tsx:route:/orders/:id/edit";
const EDIT_PAGE: &str = "ts:web/EditPage.tsx:EditPage";
const UPDATE_API: &str = "cs:Api:M:Shop.OrderController.Update(System.Int32)";
const ORDER_LOAD: &str = "cs:Api:M:Shop.OrderService.Load(System.Int32)";
const INVOICE_LOAD: &str = "cs:Api:M:Shop.InvoiceService.Load";
const ORDER_SAVE: &str = "cs:Api:M:Shop.OrderRepository.Save";
const ORDER_LOAD_ALL: &str = "cs:Api:M:Shop.OrderService.LoadAll";
const NIGHTLY_JOB: &str = "cs:Api:M:Shop.Nightly.Run";
const ORDERS_DB_SET: &str = "cs:Api:P:Shop.ShopDbContext.Orders";

type TableUserView = (String, Vec<SqlOperation>, Option<String>, Vec<String>);

fn build_named(id: &str, name: &str) -> Symbol {
    Symbol {
        name: name.to_owned(),
        ..build_symbol(id, "same")
    }
}

fn build_shop() -> Snapshot {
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

fn list_match_ids(needle: &str) -> Vec<String> {
    let graph = CodeGraph::new(&build_shop());

    find_symbols(&graph, needle)
        .into_iter()
        .map(|found| found.id)
        .collect()
}

#[test]
fn exact_id_returns_only_that_symbol() {
    assert_eq!(list_match_ids(ORDER_LOAD), [ORDER_LOAD]);
}

#[test]
fn method_name_matches_every_class_that_has_it() {
    assert_eq!(list_match_ids("Load"), [INVOICE_LOAD, ORDER_LOAD]);
}

#[test]
fn full_name_ignores_case_and_wins_over_partial_matches() {
    assert_eq!(list_match_ids("orderservice.load"), [ORDER_LOAD]);
}

#[test]
fn nothing_matches_returns_empty() {
    assert_eq!(list_match_ids("Shipment"), Vec::<String>::new());
}

#[test]
fn reach_lists_the_page_and_api_above_and_the_table_below() {
    let graph = CodeGraph::new(&build_shop());
    let reach = trace_symbol_reach(ORDER_LOAD, &graph);
    let routes: Vec<&str> = reach
        .entrypoints
        .iter()
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();
    let tables: Vec<(&str, &[SqlOperation])> = reach
        .tables
        .iter()
        .map(|table| (table.table.as_str(), table.operations.as_slice()))
        .collect();

    assert_eq!(routes, ["PUT /orders/{id}", "/orders/:id/edit"]);
    assert_eq!(tables, [("orders", [SqlOperation::Update].as_slice())]);
}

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

#[test]
fn description_lists_one_level_up_and_down_and_its_own_tables() {
    let graph = CodeGraph::new(&build_shop());
    let service = describe_symbol(&graph, ORDER_LOAD).unwrap();
    let repository = describe_symbol(&graph, ORDER_SAVE).unwrap();
    let names_above: Vec<&str> = service
        .callers
        .iter()
        .map(|caller| caller.name.as_str())
        .collect();
    let names_below: Vec<&str> = service
        .callees
        .iter()
        .map(|callee| callee.name.as_str())
        .collect();
    let repository_tables: Vec<&str> = repository
        .tables
        .iter()
        .map(|table| table.table.as_str())
        .collect();

    assert_eq!(names_above, ["OrderController.Update"]);
    assert_eq!(names_below, ["OrderRepository.Save"]);
    assert_eq!(service.tables.len(), 0);
    assert_eq!(repository_tables, ["orders"]);
    assert_eq!(describe_symbol(&graph, "cs:Api:M:Missing"), None);
}

fn list_tree_targets(answer_tree: &digua_core::trace::BackendTree) -> Vec<String> {
    answer_tree
        .edges
        .iter()
        .map(|edge| edge.to.clone())
        .collect()
}

#[test]
fn page_route_answers_with_its_apis_and_their_trees() {
    let graph = CodeGraph::new(&build_shop());
    let Some(RouteAnswer::Page { page, trees }) = find_route(&graph, "/orders/:id/edit") else {
        panic!("page route not found");
    };
    let api_routes: Vec<&str> = page
        .api_paths
        .iter()
        .map(|api| api.route.as_str())
        .collect();
    let tree_entries: Vec<&str> = trees.iter().map(|tree| tree.entry_id.as_str()).collect();

    assert_eq!(api_routes, ["PUT /orders/{id}"]);
    assert_eq!(tree_entries, [UPDATE_API]);
    assert!(list_tree_targets(&trees[0]).contains(&ORDER_SAVE.to_owned()));
}

#[test]
fn api_route_answers_with_its_backend_tree() {
    let graph = CodeGraph::new(&build_shop());
    let Some(RouteAnswer::Api { tree }) = find_route(&graph, "PUT /orders/{id}") else {
        panic!("api route not found");
    };

    assert_eq!(tree.entry_id, UPDATE_API);
    assert!(list_tree_targets(&tree).contains(&ORDER_LOAD.to_owned()));
    assert_eq!(find_route(&graph, "GET /missing"), None);
}

#[test]
fn note_target_prefers_a_route_over_a_symbol_name() {
    let graph = CodeGraph::new(&build_shop());

    assert_eq!(
        resolve_note_target(&graph, "PUT /orders/{id}"),
        TargetLookup::Found(NoteTarget::Route("PUT /orders/{id}".to_owned()))
    );
    assert_eq!(
        resolve_note_target(&graph, "card:cs:Shop.OrderService"),
        TargetLookup::Found(NoteTarget::Card("cs:Shop.OrderService".to_owned()))
    );
    assert_eq!(
        resolve_note_target(&graph, "Shipment"),
        TargetLookup::Missing
    );
}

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

#[test]
fn table_note_uses_the_qualified_name_the_report_shows() {
    let mut shop = build_shop();

    shop.db_access = vec![build_db_access(
        ORDER_SAVE,
        "UPDATE shop.orders SET total = 1",
    )];

    let graph = CodeGraph::new(&shop);

    assert_eq!(
        resolve_note_target(&graph, "table:orders"),
        TargetLookup::Found(NoteTarget::Table("shop.orders".to_owned()))
    );
    assert_eq!(
        resolve_note_target(&graph, "table:payments"),
        TargetLookup::Found(NoteTarget::Table("payments".to_owned()))
    );
}
