//! 功能：相依地圖
//! 規則：後端專案裡照檔案所在的資料夾分組；找不到檔案位置的類別才照 namespace 分

use crate::fixtures::dependency_folders::{
    FORMS, build_forms, build_map, find_unit, list_level_names,
};

/// 同一個 namespace 的類別分散在 Flow、Schema/Fields 等資料夾，地圖上就分成這幾個資料夾
#[test]
fn backend_classes_follow_their_folders_below_one_namespace() {
    let map = build_map(&build_forms());

    assert_eq!(
        list_level_names(&map, FORMS),
        [
            "backend:Ims.Core/Forms/Flow Folder Flow",
            "backend:Ims.Core/Forms/FormInstanceAggregate Folder FormInstanceAggregate",
            "backend:Ims.Core/Forms/Legacy Namespace Legacy",
            "backend:Ims.Core/Forms/Schema/Fields Folder Schema/Fields",
        ]
    );
}

/// 檔案裡只有宣告、沒有方法的 record，照樣放進它的資料夾
#[test]
fn memberless_record_is_placed_by_its_declaration() {
    let map = build_map(&build_forms());

    assert_eq!(
        find_unit(&map, "cs:Ims.Core.Forms.CellValue")
            .unwrap()
            .parent
            .as_deref(),
        Some("backend:Ims.Core/Forms/Schema/Fields")
    );
}

/// 自動產生、檔案不在專案資料夾裡的類別，放到 namespace 最後一段 Legacy 底下
#[test]
fn class_without_a_location_inside_the_project_falls_back_to_its_namespace() {
    let map = build_map(&build_forms());

    assert_eq!(
        find_unit(&map, "cs:Ims.Core.Forms.Legacy.Old")
            .unwrap()
            .parent
            .as_deref(),
        Some("backend:Ims.Core/Forms/Legacy")
    );
}
