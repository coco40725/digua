//! 功能：相依地圖
//! 規則：每個單元寫出底下有幾個類別，也分得出各種類別有幾個

use std::collections::BTreeMap;

use digua_core::view::architecture::ClassKind;

use crate::fixtures::dependency_folders::{build_forms, build_frontend, find_unit};
use crate::fixtures::dependency_map::build_layered_backend;
use crate::fixtures::{dependency_folders, dependency_map};

/// Api、Core、Service 各有 2 個類別，Infrastructure 有 1 個
#[test]
fn project_counts_its_classes() {
    let map = dependency_map::build_map(&build_layered_backend());
    let class_counts: Vec<(String, usize)> = map
        .units
        .iter()
        .filter(|unit| unit.parent.is_none())
        .map(|unit| (unit.name.clone(), unit.class_count))
        .collect();

    assert_eq!(
        class_counts,
        [
            ("Ims.Api".to_owned(), 2),
            ("Ims.Core".to_owned(), 2),
            ("Ims.Infrastructure".to_owned(), 1),
            ("Ims.Service".to_owned(), 2),
        ]
    );
}

/// 資料夾裡讀得到宣告的有一個 class 和一個 record，各算 1 個
#[test]
fn folder_kinds_count_declared_types_below_it() {
    let map = dependency_folders::build_map(&build_forms());
    let fields = find_unit(&map, "backend:Ims.Core/Forms/Schema/Fields").unwrap();

    assert_eq!(
        fields.kinds,
        BTreeMap::from([(ClassKind::Class, 1), (ClassKind::Record, 1)])
    );
}

/// 前端資料夾裡有一個元件檔、一個 hook 檔、一個一般函式檔，三種各算 1 個
#[test]
fn frontend_folder_kinds_tell_components_hooks_and_functions_apart() {
    let map = dependency_folders::build_map(&build_frontend());

    assert_eq!(
        find_unit(&map, "frontend:eform/guideRoller").unwrap().kinds,
        BTreeMap::from([
            (ClassKind::Component, 1),
            (ClassKind::Hook, 1),
            (ClassKind::Function, 1),
        ])
    );
}
