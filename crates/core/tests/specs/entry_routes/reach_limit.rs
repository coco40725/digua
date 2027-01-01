//! 功能：入口清單和路線
//! 規則：一個入口最多往外走 4000 個方法，再遠的資料表和服務不會列出來

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::SystemUseKind;

use crate::fixtures::architecture_view::{
    build_backend_map, build_class, build_entry, build_use, build_view, find_catalog_routes,
};

/// 排程直接呼叫 3998 個方法，第一個方法讀的表有列；呼叫 3999 個就到上限，只剩排程自己讀的表
#[test]
fn tables_behind_the_four_thousandth_method_are_left_out() {
    assert_eq!(list_reached_tables(3998), ["own", "behind"]);
    assert_eq!(list_reached_tables(3999), ["own"]);
}

fn list_reached_tables(callee_count: usize) -> Vec<String> {
    let calls = (0..callee_count).map(|index| {
        build_use(
            "Run",
            "class:cs:Steps",
            Some(&format!("Step{index}")),
            SystemUseKind::Calls,
        )
    });
    let own_read = build_use("Run", "table:own", None, SystemUseKind::Reads);
    let job = build_class("cs:Job", "Job.cs", calls.chain([own_read]).collect());
    let steps = build_class(
        "cs:Steps",
        "Steps.cs",
        vec![build_use(
            "Step0",
            "table:behind",
            None,
            SystemUseKind::Reads,
        )],
    );
    let entry = build_entry(EntrypointKind::Job, "Job.Run", "cs:Job", "Run");
    let view = build_view(build_backend_map(vec![job, steps], vec![entry]));
    let mut tables: Vec<String> = find_catalog_routes(&view, "Job.Run")
        .into_iter()
        .map(|route| route.label)
        .collect();

    tables.sort_by(|left, right| right.cmp(left));

    tables
}
