//! 功能：循環相依
//! 規則：循環不超過 12 個單元時，保證找到的是引用最少的一組；超過時會註明不保證

use digua_core::view::architecture::{FeedbackArcSet, WeightedArc};

use crate::fixtures::dependency_map::{build_frontend, build_map};
use crate::fixtures::feedback_arc_set::create_arc;

/// 12 個單元繞成一圈，標明是最少的；13 個就標明不保證
#[test]
fn twelve_units_are_still_solved_exactly_and_thirteen_are_not() {
    let ring = |node_count: usize| -> Vec<WeightedArc> {
        (0..node_count)
            .map(|from| create_arc(from, (from + 1) % node_count, if from == 5 { 1 } else { 9 }))
            .collect()
    };

    assert!(FeedbackArcSet::new(12, &ring(12)).exact);
    assert_eq!(FeedbackArcSet::new(12, &ring(12)).arcs, [5]);
    assert!(!FeedbackArcSet::new(13, &ring(13)).exact);
}

/// 地圖上 12 個資料夾繞成一圈：標明是最少的；13 個就標明不保證
#[test]
fn the_map_says_whether_its_answer_is_the_smallest() {
    assert_eq!(list_exact_marks(12), [true]);
    assert_eq!(list_exact_marks(13), [false]);
}

fn list_exact_marks(folder_count: usize) -> Vec<bool> {
    let ids: Vec<String> = (0..folder_count)
        .map(|index| format!("ts:web/src/f{index:02}/File.ts:run"))
        .collect();
    let edges: Vec<(&str, &str)> = (0..folder_count)
        .map(|index| {
            (
                ids[index].as_str(),
                ids[(index + 1) % folder_count].as_str(),
            )
        })
        .collect();

    build_map(&build_frontend(&["web/tsconfig.json"], &edges))
        .find_level(None)
        .into_iter()
        .flat_map(|level| &level.cycle_breaks)
        .map(|cycle_break| cycle_break.exact)
        .collect()
}
