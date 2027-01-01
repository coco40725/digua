//! 功能：用指令查報告
//! 規則：查相依地圖，不給名稱就回最上層，給資料夾名稱就回那一層，回答包含違規和怎麼解開循環

use digua_core::query::{DependencyLookup, find_dependency_level};

use crate::fixtures::cycle_breaks::{build_lopsided_cycle, build_view, list_root_breaks};

/// 最上層有循環時，回答裡有要拿掉的那 1 筆引用
#[test]
fn dependency_query_answers_the_cycle_breaks_of_the_level() {
    let view = build_view(&build_lopsided_cycle());
    let DependencyLookup::Found(answer) = find_dependency_level(&view, None) else {
        panic!("top level not found");
    };

    assert_eq!(answer.cycle_breaks, list_root_breaks(&view));
    assert_eq!(answer.cycle_breaks[0].references, 1);
}
