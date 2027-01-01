//! 功能：相依地圖
//! 規則：寫在類別裡面的類別算外層類別的一部分，不另外列出

use digua_core::schema::EdgeKind;
use digua_core::view::architecture::DependencyMap;

use crate::fixtures::dependency_types::{
    build_backend, build_located, build_map, count_cycles, create_declaration,
};
use crate::support::build_edge;

const DESCRIBE: &str = "cs:Ims.Api:M:Ims.Api.GraphQL.OperationLogListener.Describe";

const DISPOSE: &str = "cs:Ims.Api:M:Ims.Api.GraphQL.OperationLogListener.MarkOnDispose.Dispose";

const LISTENER_PATH: &str = "Ims.Api/GraphQL/OperationLogListener.cs";

/// 內層和外層類別互相呼叫，地圖上只有外層那一個，也不會多出循環
#[test]
fn a_nested_type_is_part_of_its_outer_type_and_their_calls_make_no_cycle() {
    let snapshot = build_backend(
        vec![
            build_located(DESCRIBE, "OperationLogListener.Describe", LISTENER_PATH),
            build_located(DISPOSE, "MarkOnDispose.Dispose", LISTENER_PATH),
        ],
        vec![
            build_edge(DESCRIBE, DISPOSE, EdgeKind::Calls),
            build_edge(DISPOSE, DESCRIBE, EdgeKind::Calls),
        ],
        vec![
            create_declaration(
                "cs:Ims.Api:T:Ims.Api.GraphQL.OperationLogListener",
                LISTENER_PATH,
            ),
            create_declaration(
                "cs:Ims.Api:T:Ims.Api.GraphQL.OperationLogListener.MarkOnDispose",
                LISTENER_PATH,
            ),
        ],
    );
    let map = build_map(&snapshot);
    let unit_ids = list_unit_ids(&map);

    assert!(
        unit_ids.contains(&"cs:Ims.Api.GraphQL.OperationLogListener"),
        "{unit_ids:?}"
    );
    assert!(
        !unit_ids.contains(&"cs:Ims.Api.GraphQL.OperationLogListener.MarkOnDispose"),
        "{unit_ids:?}"
    );
    assert_eq!(count_cycles(&map), 0);
}

fn list_unit_ids(map: &DependencyMap) -> Vec<&str> {
    map.units.iter().map(|unit| unit.id.as_str()).collect()
}
