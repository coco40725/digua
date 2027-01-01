//! 功能：相依地圖
//! 規則：在這一層跟誰都沒連的單元會標出來；只連到這一層外面或資料庫的，也算沒連

use digua_core::schema::EdgeKind;
use digua_core::view::architecture::DependencyLevel;

use crate::fixtures::dependency_map::{
    API_GET, CORE_RULE, SERVICE_LOAD, build_backend, build_frontend, build_map, find_edge,
};
use crate::support::{build_db_access, build_edge};

/// styles 只有自己裡面的檔案互相用，被標成沒有相連
#[test]
fn unit_that_no_edge_touches_is_isolated() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/styles/theme.ts:theme",
                "ts:web/src/styles/tokens.ts:tokens",
            ),
        ],
    );
    let map = build_map(&snapshot);
    let isolated: Vec<&str> = map
        .find_level(None)
        .unwrap()
        .units
        .iter()
        .filter(|unit| unit.isolated)
        .map(|unit| unit.id.as_str())
        .collect();

    assert_eq!(isolated, ["frontend:styles"]);
}

/// help 只跟 features 外面的資料夾有來往，在 features 這一層標成沒有相連，在最上層則沒有任何單元被標
#[test]
fn unit_linked_only_to_units_outside_its_level_is_isolated() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/features/orders/List.tsx:List",
                "ts:web/src/features/billing/Total.tsx:Total",
            ),
            (
                "ts:web/src/features/help/Help.tsx:Help",
                "ts:web/src/lib/http.ts:send",
            ),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/features/help/Help.tsx:Help",
            ),
        ],
    );
    let map = build_map(&snapshot);
    let features = map.find_level(Some("frontend:features")).unwrap();

    assert_eq!(list_isolated(features), ["frontend:features/help"]);
    assert_eq!(
        list_isolated(map.find_level(None).unwrap()),
        [] as [&str; 0]
    );
}

/// Core 只讀資料庫、跟其他專案沒有線，被標成沒有相連，連到資料庫的線還在
#[test]
fn unit_linked_only_to_a_database_on_the_top_level_is_isolated() {
    let mut snapshot = build_backend(vec![build_edge(API_GET, SERVICE_LOAD, EdgeKind::Calls)]);

    snapshot.db_access = vec![build_db_access(CORE_RULE, "SELECT id FROM rules")];

    let map = build_map(&snapshot);
    let root = map.find_level(None).unwrap();

    assert!(find_edge(root, "backend:Ims.Core", "database").is_some());
    assert_eq!(
        list_isolated(root),
        ["backend:Ims.Core", "backend:Ims.Infrastructure"]
    );
}

fn list_isolated(level: &DependencyLevel) -> Vec<&str> {
    level
        .units
        .iter()
        .filter(|unit| unit.isolated)
        .map(|unit| unit.id.as_str())
        .collect()
}
