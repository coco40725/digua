use digua_core::schema::Snapshot;
use digua_core::trace::trace_impact;
use digua_core::view::architecture::{DependencyLevel, DependencyMap};
use digua_core::view::{ReportInputs, build_view_data, compose_report_extensions};

const DEMO_HEAD_SNAPSHOT: &str = include_str!("../../../viewer/e2e/fixtures/head-snapshot.json");

fn build_demo_map() -> Option<DependencyMap> {
    let head: Snapshot = serde_json::from_str(DEMO_HEAD_SNAPSHOT).ok()?;
    let report = trace_impact(&head, &head);
    let extensions = compose_report_extensions(&head, &head, ReportInputs::default());
    let view = build_view_data(&report, (&head, &head), extensions);

    view.architecture
        .map(|architecture| architecture.dependencies)
}

fn describe_edges(level: &DependencyLevel) -> Vec<String> {
    level
        .edges
        .iter()
        .map(|edge| format!("{} > {} ({})", edge.from, edge.to, edge.count))
        .collect()
}

#[test]
fn demo_shop_root_level_counts_references_between_folders_projects_and_externals() {
    let map = build_demo_map().unwrap();
    let root = map.find_level(None).unwrap();

    assert_eq!(
        describe_edges(root),
        [
            "backend:Shop.Api > database (6)",
            "backend:Shop.Api > http (2)",
            "backend:Shop.Api > service:GCS (1)",
            "backend:Shop.Api > service:Redis (1)",
            "frontend:api > backend:Shop.Api (2)",
            "frontend:checkout > frontend:api (1)",
            "frontend:checkout > http (1)",
            "frontend:customers > backend:Shop.Api (1)",
            "frontend:orders > backend:Shop.Api (3)",
            "frontend:orders > frontend:api (1)",
            "frontend:orders > http (1)",
            "frontend:src > frontend:checkout (1)",
            "frontend:src > frontend:customers (1)",
            "frontend:src > frontend:orders (2)",
            "frontend:test > frontend:orders (1)",
        ]
    );
    assert_eq!(root.cycles, Vec::<Vec<String>>::new());
}

#[test]
fn demo_shop_backend_sits_below_every_frontend_folder() {
    let map = build_demo_map().unwrap();
    let ranks: Vec<(String, usize)> = map
        .find_level(None)
        .unwrap()
        .units
        .iter()
        .map(|unit| (unit.id.clone(), unit.rank))
        .collect();

    assert_eq!(
        ranks,
        [
            ("frontend:src".to_owned(), 0),
            ("frontend:api".to_owned(), 2),
            ("frontend:checkout".to_owned(), 1),
            ("frontend:customers".to_owned(), 1),
            ("frontend:orders".to_owned(), 1),
            ("frontend:test".to_owned(), 0),
            ("backend:Shop.Api".to_owned(), 3),
        ]
    );
}

#[test]
fn demo_shop_database_group_lists_every_table_the_code_touches() {
    let map = build_demo_map().unwrap();
    let database = map
        .externals
        .iter()
        .find(|group| group.id == "database")
        .unwrap();

    assert_eq!(
        database.members,
        [
            "shop.customers",
            "shop.order_audit",
            "shop.order_items",
            "shop.orders",
            "shop.payments",
        ]
    );
    assert_eq!(database.count, 6);
}
