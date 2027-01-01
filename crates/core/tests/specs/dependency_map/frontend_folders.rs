//! 功能：相依地圖
//! 規則：前端照 `src` 底下的資料夾一層層分；中間只有一個子資料夾的幾層併成一步，第一層不併

use crate::fixtures::dependency_folders::list_level_names;
use crate::fixtures::dependency_map::{describe_edges, list_root_units};
use crate::fixtures::{dependency_folders, dependency_map};

/// 最上層是 api、features、pages 三個資料夾；直接放在 `src` 的 `main.tsx` 不畫，只記數量 1
#[test]
fn frontend_units_are_the_first_folders_below_src_and_root_files_stay_off_the_map() {
    let snapshot = dependency_map::build_frontend(
        &["web/tsconfig.json"],
        &[
            ("ts:web/src/main.tsx:main", "ts:web/src/pages/Home.tsx:Home"),
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/features/orders/OrderList.tsx:OrderList",
            ),
            (
                "ts:web/src/features/orders/OrderList.tsx:OrderList",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/features/cart/Cart.tsx:Cart",
                "ts:web/src/api/client.ts:send",
            ),
        ],
    );
    let map = dependency_map::build_map(&snapshot);

    assert_eq!(
        list_root_units(&map),
        [
            "frontend:api Folder 1",
            "frontend:features Folder 2",
            "frontend:pages Folder 1",
        ]
    );
    assert_eq!(
        describe_edges(map.find_level(None).unwrap()),
        [
            "frontend:features > frontend:api (2)",
            "frontend:pages > frontend:features (1)",
        ]
    );
    assert_eq!(map.skipped_root_files, 1);
    assert_eq!(
        describe_edges(map.find_level(Some("frontend:features")).unwrap()),
        [
            "frontend:features/cart > frontend:api (1)",
            "frontend:features/orders > frontend:api (1)",
            "frontend:pages > frontend:features/orders (1)",
        ]
    );
}

/// model/deep/only 中間各層都沒有檔案，合成一個單元「model/deep/only」；直接放在資料夾裡的檔案跟子資料夾並列
#[test]
fn frontend_folders_go_as_deep_as_the_files_and_single_child_chains_collapse() {
    let map = dependency_folders::build_map(&dependency_folders::build_frontend());

    assert_eq!(
        list_level_names(&map, "frontend:eform/guideRoller"),
        [
            "frontend:eform/guideRoller/hooks Folder hooks",
            "frontend:eform/guideRoller/model/deep/only Folder model/deep/only",
            "frontend:eform/guideRoller/pages Folder pages",
        ]
    );
    assert_eq!(
        list_level_names(&map, "frontend:eform"),
        [
            "frontend:eform/guideRoller Folder guideRoller",
            "ts:web/src/eform/Shell.tsx Class Shell.tsx",
        ]
    );
}

/// `src/solo` 底下只有 inner，最上層還是寫 solo，打開才看到 inner
#[test]
fn first_folder_below_src_never_collapses_into_its_only_child() {
    let map = dependency_folders::build_map(&dependency_folders::build_frontend());
    let root_ids: Vec<&str> = map
        .units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| unit.id.as_str())
        .collect();

    assert_eq!(root_ids, ["frontend:eform", "frontend:solo"]);
    assert_eq!(
        list_level_names(&map, "frontend:solo"),
        ["frontend:solo/inner Folder inner"]
    );
}
