//! 功能：相依地圖
//! 規則：不同專案裡沒寫 namespace 的同名類別，各算各的

use digua_core::schema::EdgeKind;

use crate::fixtures::dependency_types::{
    build_backend, build_located, build_map, create_declaration, list_root_edges,
};
use crate::support::build_edge;

const API_MAIN: &str = "cs:Ims.Api:M:Program.<Main>$(System.String[])";

const API_GET: &str = "cs:Ims.Api:M:Ims.Api.Orders.OrderController.Get";

const TOOL_MAIN: &str = "cs:MesRedo:M:Program.<Main>$(System.String[])";

const TOOL_SAVE: &str = "cs:MesRedo:M:ConsoleSink.Save";

/// 兩個專案各有一個 `Program`，各自放在自己的專案底下，兩個專案之間不會多出一條線
#[test]
fn types_without_a_namespace_stay_apart_in_each_project() {
    let snapshot = build_backend(
        vec![
            build_located(API_MAIN, "Program.<Main>$", "Ims.Api/Program.cs"),
            build_located(
                API_GET,
                "OrderController.Get",
                "Ims.Api/Orders/OrderController.cs",
            ),
            build_located(TOOL_MAIN, "Program.<Main>$", "MesRedo/Program.cs"),
            build_located(TOOL_SAVE, "ConsoleSink.Save", "MesRedo/Program.cs"),
        ],
        vec![
            build_edge(API_MAIN, API_GET, EdgeKind::Calls),
            build_edge(TOOL_MAIN, TOOL_SAVE, EdgeKind::Calls),
        ],
        vec![
            create_declaration("cs:Ims.Api:T:Program", "Ims.Api/Program.cs"),
            create_declaration("cs:MesRedo:T:Program", "MesRedo/Program.cs"),
            create_declaration("cs:MesRedo:T:ConsoleSink", "MesRedo/Program.cs"),
        ],
    );
    let map = build_map(&snapshot);
    let parents: Vec<(&str, Option<&str>)> = map
        .units
        .iter()
        .filter(|unit| unit.name == "Program")
        .map(|unit| (unit.id.as_str(), unit.parent.as_deref()))
        .collect();
    let root_edges = list_root_edges(&map);

    assert_eq!(
        parents,
        [
            ("cs:Ims.Api.Program", Some("backend:Ims.Api")),
            ("cs:MesRedo.Program", Some("backend:MesRedo")),
        ]
    );
    assert!(
        !root_edges.contains(&"backend:Ims.Api > backend:MesRedo".to_owned()),
        "{root_edges:?}"
    );
}
