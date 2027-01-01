//! 功能：相依地圖
//! 規則：有好幾個前端專案時，最上層先列專案，打開才是資料夾

use crate::fixtures::dependency_map::{build_frontend, build_map, describe_edges, list_root_units};

/// 有 admin 和 shop 兩個前端專案，最上層就是這兩個；打開 admin 才看到 pages 連到 api
#[test]
fn several_frontend_packages_each_come_before_their_folders() {
    let snapshot = build_frontend(
        &["apps/admin/tsconfig.json", "apps/shop/tsconfig.json"],
        &[
            (
                "ts:apps/admin/src/pages/Users.tsx:Users",
                "ts:apps/admin/src/api/users.ts:load",
            ),
            (
                "ts:apps/shop/src/pages/Cart.tsx:Cart",
                "ts:apps/shop/src/api/cart.ts:load",
            ),
        ],
    );
    let map = build_map(&snapshot);

    assert_eq!(
        list_root_units(&map),
        ["frontend:admin Package 2", "frontend:shop Package 2"]
    );
    assert_eq!(
        describe_edges(map.find_level(Some("frontend:admin")).unwrap()),
        ["frontend:admin/pages > frontend:admin/api (1)"]
    );
}
