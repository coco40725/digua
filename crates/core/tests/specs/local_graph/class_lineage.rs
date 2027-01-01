//! 功能：局部圖
//! 規則：類別寫出它繼承誰、實作哪些介面；一般的呼叫不算

use digua_core::view::architecture::SystemUseKind;

use crate::fixtures::architecture_view::{
    build_backend_map, build_class, build_lineage_use, build_view,
};

/// `DailyHandler` 覆寫 Handler 的方法，寫成繼承 Handler；Handler 寫成實作 `IHandler`
#[test]
fn overrides_become_extends_and_implementations_become_implements_but_calls_do_not() {
    let interface = build_class(
        "cs:Mcp.IHandler",
        "IHandler.cs",
        vec![build_lineage_use(
            "class:cs:Mcp.Handler`1",
            SystemUseKind::Implements,
        )],
    );
    let base = build_class(
        "cs:Mcp.Handler`1",
        "Handler.cs",
        vec![build_lineage_use(
            "class:cs:Mcp.DailyHandler",
            SystemUseKind::Overrides,
        )],
    );
    let child = build_class(
        "cs:Mcp.DailyHandler",
        "DailyHandler.cs",
        vec![build_lineage_use(
            "class:cs:Mcp.Handler`1",
            SystemUseKind::Calls,
        )],
    );

    let view = build_view(build_backend_map(vec![interface, base, child], Vec::new()));

    let child_lineage = &view.lineage["cs:Mcp.DailyHandler"];
    let base_lineage = &view.lineage["cs:Mcp.Handler`1"];

    assert_eq!(child_lineage.extends, vec!["cs:Mcp.Handler`1"]);
    assert_eq!(child_lineage.implements.len(), 0);
    assert_eq!(base_lineage.implements, vec!["cs:Mcp.IHandler"]);
    assert_eq!(base_lineage.extends.len(), 0);
    assert!(!view.lineage.contains_key("cs:Mcp.IHandler"));
}

/// 同一個介面實作了好幾個方法，介面名稱只列一次
#[test]
fn lineage_lists_each_parent_once_in_first_seen_order() {
    let target = "class:cs:Child";
    let second = build_class(
        "cs:Second",
        "Second.cs",
        vec![build_lineage_use(target, SystemUseKind::Implements)],
    );
    let first = build_class(
        "cs:First",
        "First.cs",
        vec![
            build_lineage_use(target, SystemUseKind::Implements),
            build_lineage_use(target, SystemUseKind::Implements),
        ],
    );

    let view = build_view(build_backend_map(vec![second, first], Vec::new()));

    assert_eq!(
        view.lineage["cs:Child"].implements,
        vec!["cs:Second", "cs:First"]
    );
}
