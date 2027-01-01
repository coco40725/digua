//! 功能：相依規則
//! 規則：線底下只要有一對檔案違規，整條線就標成違規，並指出違反哪條規則

use crate::fixtures::dependency_map::{
    build_map, build_ruled_frontend, create_rule, find_components_to_model,
};

/// `Button.tsx` 用到 `order.ts` 違規，components 到 model 的線標成違規，指出是「components-not-model」
#[test]
fn one_violating_file_pair_marks_the_line_and_names_the_broken_rule() {
    let rule = create_rule(
        "components-not-model",
        &[
            (
                "web/src/components/Button.tsx",
                "web/src/model/order.ts",
                true,
            ),
            (
                "web/src/components/Table.tsx",
                "web/src/model/price.ts",
                false,
            ),
        ],
    );
    let map = build_map(&build_ruled_frontend(vec![rule]));
    let edge = find_components_to_model(&map).unwrap();

    assert!(edge.violation);
    assert_eq!(edge.violated_rules, [0].into_iter().collect());
}
