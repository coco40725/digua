//! 功能：相依規則
//! 規則：一條線底下的每一對檔案都有規則檢查，這條線才算有守住

use crate::fixtures::dependency_map::{
    build_map, build_ruled_frontend, create_rule, find_components_to_model,
};

/// components 到 model 有兩對檔案，只有一對有規則檢查時不算守住；兩對都有時才算，並列出兩條規則
#[test]
fn a_line_is_guarded_only_when_a_rule_checks_every_file_pair_under_it() {
    let button_only = create_rule(
        "components-layer",
        &[(
            "web/src/components/Button.tsx",
            "web/src/model/order.ts",
            false,
        )],
    );
    let table_only = create_rule(
        "table-to-price",
        &[(
            "web/src/components/Table.tsx",
            "web/src/model/price.ts",
            false,
        )],
    );
    let half_checked = build_map(&build_ruled_frontend(vec![button_only.clone()]));
    let fully_checked = build_map(&build_ruled_frontend(vec![button_only, table_only]));

    assert!(
        find_components_to_model(&half_checked)
            .unwrap()
            .rules
            .is_empty()
    );
    assert_eq!(
        find_components_to_model(&fully_checked).unwrap().rules,
        [0, 1].into_iter().collect()
    );
    assert_eq!(fully_checked.boundary_rules[1].name, "table-to-price");
}

/// 專案沒寫任何規則時，線不算守住，也不算違規
#[test]
fn a_line_without_any_rule_is_neither_guarded_nor_a_violation() {
    let map = build_map(&build_ruled_frontend(Vec::new()));
    let edge = find_components_to_model(&map).unwrap();

    assert!(edge.rules.is_empty());
    assert!(!edge.violation);
}
