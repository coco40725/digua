//! 功能：局部圖
//! 規則：前端的檔案照 `src` 底下兩層資料夾分框，專案根目錄的檔案放在專案那一框

use digua_core::view::architecture::SystemRegion;

use crate::fixtures::architecture_view::{
    build_file, build_map, build_module, build_project, build_view,
};

/// `src/eform/engine` 和更裡面的 model 同一框；`src/lib` 自己一框；`vite.config.ts` 放在 frontend 那一框
#[test]
fn frontend_project_splits_into_boxes_by_two_folders_under_src() {
    let classes = |path: &str| vec![build_file(path)];
    let modules = vec![
        build_module(".", classes("frontend/vite.config.ts")),
        build_module("src", classes("frontend/src/main.tsx")),
        build_module(
            "src/eform/engine",
            classes("frontend/src/eform/engine/runtime.ts"),
        ),
        build_module(
            "src/eform/engine/model",
            classes("frontend/src/eform/engine/model/field.ts"),
        ),
        build_module(
            "src/eform/productionRecord/pages",
            classes("frontend/src/eform/productionRecord/pages/RecordPage.tsx"),
        ),
        build_module("src/lib", classes("frontend/src/lib/dates.ts")),
        build_module("e2e/support", classes("frontend/e2e/support/drivers.ts")),
    ];
    let project = build_project("frontend", SystemRegion::Frontend, modules);

    let view = build_view(build_map(vec![project], Vec::new()));

    let boxes: Vec<String> = view
        .groups
        .iter()
        .map(|group| {
            let names: Vec<&str> = group
                .modules
                .iter()
                .map(|module| module.name.as_str())
                .collect();

            format!("{}: {}", group.name, names.join(", "))
        })
        .collect();

    assert_eq!(
        boxes,
        vec![
            "frontend: .",
            "src: src",
            "eform/engine: src/eform/engine, src/eform/engine/model",
            "eform/productionRecord: src/eform/productionRecord/pages",
            "lib: src/lib",
            "e2e/support: e2e/support",
        ]
    );
    assert!(view.groups.iter().all(|group| group.region == SystemRegion::Frontend && group.path == "frontend/project"));
}
