//! 功能：循環相依
//! 規則：同一個循環的單元排在一起，中間不插別的單元

use crate::fixtures::dependency_order::{HOME, HOME_TITLE, build_map, list_in_order};

/// pages 和 zone 是一個循環，同一排的 quick 照字母會排在中間，實際排在它們後面
#[test]
fn members_of_one_cycle_stay_together_between_units_of_the_same_rank() {
    let map = build_map(&[
        ("ts:web/src/app/App.tsx:App", HOME),
        (
            "ts:web/src/app/App.tsx:App",
            "ts:web/src/quick/Quick.tsx:Quick",
        ),
        (
            "ts:web/src/app/App.tsx:App",
            "ts:web/src/zone/Zone.tsx:Zone",
        ),
        (HOME, "ts:web/src/zone/Zone.tsx:Zone"),
        ("ts:web/src/zone/Zone.tsx:Zone", HOME_TITLE),
    ]);
    let root = map.find_level(None).unwrap();

    assert_eq!(
        list_in_order(root),
        [
            "frontend:app",
            "frontend:pages",
            "frontend:zone",
            "frontend:quick"
        ]
    );
    assert_eq!(root.cycles, [["frontend:pages", "frontend:zone"]]);
}
