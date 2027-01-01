//! 功能：相依地圖
//! 規則：測試程式不畫在地圖上，只記有幾個

use digua_core::schema::EdgeKind;

use crate::fixtures::dependency_map::{
    API_GET, build_frontend, build_layered_backend, build_map, build_project, describe_edges,
    list_root_units,
};
use crate::support::{build_edge, build_symbol};

/// `src/test`、`e2e` 資料夾和 `Home.test.tsx` 都不出現，記成 3 個
#[test]
fn test_folders_and_test_files_stay_off_the_map_and_are_counted() {
    let snapshot = build_frontend(
        &["web/tsconfig.json"],
        &[
            (
                "ts:web/src/pages/Home.tsx:Home",
                "ts:web/src/api/client.ts:send",
            ),
            (
                "ts:web/src/test/render.tsx:render",
                "ts:web/src/pages/Home.tsx:Home",
            ),
            ("ts:web/e2e/home.ts:visit", "ts:web/src/api/client.ts:send"),
            (
                "ts:web/src/pages/Home.test.tsx:spec",
                "ts:web/src/pages/Home.tsx:Home",
            ),
        ],
    );
    let map = build_map(&snapshot);

    assert_eq!(
        list_root_units(&map),
        ["frontend:api Folder 1", "frontend:pages Folder 1"]
    );
    assert_eq!(
        describe_edges(map.find_level(None).unwrap()),
        ["frontend:pages > frontend:api (1)"]
    );
    assert_eq!(map.skipped_test_classes, 3);
}

/// C# 測試專案 `Ims.Api.Tests` 不出現，裡面的 1 個測試類別記在數量裡
#[test]
fn backend_test_projects_stay_off_the_map() {
    let test_run = "cs:Ims.Api.Tests:M:Ims.Api.Tests.OrderTests.Run";
    let mut snapshot = build_layered_backend();

    snapshot.symbols.push(build_symbol(test_run, "same"));
    snapshot
        .edges
        .push(build_edge(test_run, API_GET, EdgeKind::Calls));
    snapshot.projects.push(build_project(
        "Ims.Api.Tests/Ims.Api.Tests.csproj",
        Some("Ims.Api.Tests"),
    ));

    let map = build_map(&snapshot);
    let root_names: Vec<&str> = map
        .units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| unit.name.as_str())
        .collect();

    assert_eq!(
        root_names,
        ["Ims.Api", "Ims.Core", "Ims.Infrastructure", "Ims.Service"]
    );
    assert_eq!(map.skipped_test_classes, 1);
}
