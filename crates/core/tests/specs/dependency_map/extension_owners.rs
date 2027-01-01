//! 功能：相依地圖
//! 規則：C# 的 extension 區塊，裡面的方法算在外面那個 static class 上

use crate::fixtures::dependency_folders::{build_forms, build_view};

/// Judge 類別底下列出 `extension(CellValue).Asks`，地圖上不會出現編譯器取的怪名字
#[test]
fn extension_block_members_land_on_their_static_class() {
    let view = build_view(&build_forms());
    let dependencies = &view.architecture.as_ref().unwrap().dependencies;
    let map = &view.architecture.as_ref().unwrap().map;
    let judge = map
        .projects
        .iter()
        .flat_map(|project| &project.modules)
        .flat_map(|module| &module.classes)
        .find(|class| class.key == "cs:Ims.Core.Forms.Judge")
        .unwrap();
    let compiler_names: Vec<&str> = dependencies
        .units
        .iter()
        .map(|unit| unit.id.as_str())
        .filter(|unit_id| unit_id.contains("<G>"))
        .collect();

    assert_eq!(judge.members, ["extension(CellValue).Asks"]);
    assert_eq!(compiler_names, Vec::<&str>::new());
}
