//! 功能：相依地圖
//! 規則：被用到的排在下面，前端和後端各自從最上面排起

use crate::fixtures::dependency_demo::build_demo_map;
use crate::fixtures::dependency_map::{
    build_frontend, build_layered_backend, build_map, list_ranks,
};

/// Api 排最上面，Service 和 Infrastructure 在第二排，Core 在最下面
#[test]
fn used_projects_rank_below_the_projects_using_them() {
    let map = build_map(&build_layered_backend());

    assert_eq!(
        list_ranks(map.find_level(None).unwrap()),
        [
            ("backend:Ims.Api".to_owned(), 0),
            ("backend:Ims.Core".to_owned(), 2),
            ("backend:Ims.Infrastructure".to_owned(), 1),
            ("backend:Ims.Service".to_owned(), 1),
        ]
    );
}

/// 前端 pages 會打後端 Api，兩個都還是排在自己那一區的最上面
#[test]
fn ranks_restart_in_each_region() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/api/client.ts:send",
                "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get",
            ),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get",
            ),
        ],
    );
    let mut backend = build_layered_backend();

    backend.symbols.extend(snapshot.symbols);
    backend.edges.extend(snapshot.edges);
    backend.projects.extend(snapshot.projects);

    let map = build_map(&backend);
    let root = map.find_level(None).unwrap();
    let ranks = list_ranks(root);

    assert!(
        ranks.contains(&("backend:Ims.Api".to_owned(), 0)),
        "{ranks:?}"
    );
    assert!(
        ranks.contains(&("frontend:pages".to_owned(), 0)),
        "{ranks:?}"
    );
}

/// 示範商店前端的 orders、checkout、customers 在第一排，api 在第二排；後端專案雖然被前端用到，仍在自己那區的第一排
#[test]
fn demo_shop_ranks_frontend_and_backend_each_from_the_top() {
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
            ("frontend:api".to_owned(), 1),
            ("frontend:checkout".to_owned(), 0),
            ("frontend:customers".to_owned(), 0),
            ("frontend:orders".to_owned(), 0),
            ("backend:Shop.Api".to_owned(), 0),
        ]
    );
    assert_eq!(map.skipped_test_classes, 1);
    assert_eq!(map.skipped_root_files, 1);
}
