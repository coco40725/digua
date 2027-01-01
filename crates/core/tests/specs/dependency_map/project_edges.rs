//! 功能：相依地圖
//! 規則：最上層列出每個專案，專案之間有引用就連線，每條線數得出有幾筆引用

use digua_core::view::architecture::SystemUseKind;

use crate::fixtures::dependency_demo::build_demo_map;
use crate::fixtures::dependency_map::{build_layered_backend, build_map, find_edge};
use crate::fixtures::{dependency_demo, dependency_map};

/// Api 有 2 個方法呼叫 Service，兩個專案之間的線就是 2 筆引用
#[test]
fn project_edges_count_every_head_edge_between_their_classes() {
    let map = build_map(&build_layered_backend());
    let root = map.find_level(None).unwrap();
    let api_to_service = find_edge(root, "backend:Ims.Api", "backend:Ims.Service").unwrap();

    assert_eq!(api_to_service.count, 2);
    assert_eq!(api_to_service.kinds.get(&SystemUseKind::Calls), Some(&2));
    assert_eq!(
        dependency_map::describe_edges(root),
        [
            "backend:Ims.Api > backend:Ims.Infrastructure (1)",
            "backend:Ims.Api > backend:Ims.Service (2)",
            "backend:Ims.Infrastructure > backend:Ims.Core (1)",
            "backend:Ims.Service > backend:Ims.Core (1)",
        ]
    );
}

/// 示範商店的最上層一共 11 條線，例如後端專案到資料庫 6 筆、前端 orders 到後端 3 筆，沒有循環
#[test]
fn demo_shop_root_level_counts_references_between_folders_projects_and_externals() {
    let map = build_demo_map().unwrap();
    let root = map.find_level(None).unwrap();

    assert_eq!(
        dependency_demo::describe_edges(root),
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
        ]
    );
    assert_eq!(root.cycles, Vec::<Vec<String>>::new());
}
