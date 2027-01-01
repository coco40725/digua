//! 功能：循環相依
//! 規則：循環藏在下層時，上層的單元寫出裡面有幾個循環

use crate::fixtures::dependency_folders::{FORMS, build_forms, build_map, find_unit};

/// Forms 底下三個資料夾繞成一圈，Forms 和它所在的專案都寫「1 個」，底下沒有循環的 Flow 不寫
#[test]
fn folder_cycle_is_found_on_the_folder_level_and_counted_on_every_ancestor() {
    let map = build_map(&build_forms());
    let forms_level = map.find_level(Some(FORMS)).unwrap();
    let nested_counts: Vec<(String, Option<usize>)> =
        ["backend:Ims.Core", FORMS, "backend:Ims.Core/Forms/Flow"]
            .into_iter()
            .map(|unit_id| {
                (
                    unit_id.to_owned(),
                    find_unit(&map, unit_id).unwrap().nested_cycles,
                )
            })
            .collect();

    assert_eq!(
        forms_level.cycles,
        [[
            "backend:Ims.Core/Forms/Flow",
            "backend:Ims.Core/Forms/FormInstanceAggregate",
            "backend:Ims.Core/Forms/Schema/Fields",
        ]]
    );
    assert_eq!(
        nested_counts,
        [
            ("backend:Ims.Core".to_owned(), Some(1)),
            (FORMS.to_owned(), Some(1)),
            ("backend:Ims.Core/Forms/Flow".to_owned(), None),
        ]
    );
}
