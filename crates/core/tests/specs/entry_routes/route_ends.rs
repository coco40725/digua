//! 功能：入口清單和路線
//! 規則：API 和排程列出最後碰到的每張資料表和每個外部服務，各有一條走得到的路線

use digua_core::schema::EntrypointKind;
use digua_core::view::architecture::{RouteEndKind, SystemMap, SystemUseKind};

use crate::fixtures::architecture_view::{
    build_backend_map, build_class, build_entry, build_use, build_view, describe_route_names,
    find_catalog_routes,
};

/// 排程的兩個方法互相呼叫也不會繞不完，列出寫入的 t2 和讀取的 t1，t2 的路線是 `A.Run` → Go → t2
#[test]
fn job_routes_are_one_per_end_with_writes_first_and_stop_at_loops() {
    let view = build_view(build_loop_map());

    let routes = find_catalog_routes(&view, "A.Run");

    let summaries: Vec<(&str, &str, bool, Option<RouteEndKind>)> = routes
        .iter()
        .map(|route| {
            (
                route.key.as_str(),
                route.label.as_str(),
                route.writes,
                route.end_kind,
            )
        })
        .collect();

    assert_eq!(
        summaries,
        vec![
            ("job:A.Run|table:t2", "t2", true, Some(RouteEndKind::Write)),
            ("job:A.Run|table:t1", "t1", false, Some(RouteEndKind::Read)),
        ]
    );
    assert_eq!(routes[0].ends.len(), 1);
    assert_eq!(routes[0].ends[0].target, "table:t2");
    assert_eq!(
        routes[0].paths[0].key,
        "route:job:A.Run|class:cs:A#Run>class:cs:B#Go>table:t2"
    );
    assert_eq!(describe_route_names(&routes[0]), vec!["A.Run > Go > t2"]);
}

/// 先列資料表 alpha、Zeta，再列外部服務 mailer
#[test]
fn service_ends_come_after_tables_and_names_sort_like_the_viewer() {
    let job_class = build_class(
        "cs:Job",
        "Job.cs",
        vec![
            build_use("Run", "external:mailer", None, SystemUseKind::Calls),
            build_use("Run", "table:Zeta", None, SystemUseKind::Reads),
            build_use("Run", "table:alpha", None, SystemUseKind::Reads),
        ],
    );
    let job = build_entry(EntrypointKind::Job, "Job.Run", "cs:Job", "Run");

    let view = build_view(build_backend_map(vec![job_class], vec![job]));

    let routes = find_catalog_routes(&view, "Job.Run");
    let labels: Vec<(&str, Option<RouteEndKind>)> = routes
        .iter()
        .map(|route| (route.label.as_str(), route.end_kind))
        .collect();

    assert_eq!(
        labels,
        vec![
            ("alpha", Some(RouteEndKind::Read)),
            ("Zeta", Some(RouteEndKind::Read)),
            ("mailer", Some(RouteEndKind::Service)),
        ]
    );
}

fn build_loop_map() -> SystemMap {
    let first = build_class(
        "cs:A",
        "A.cs",
        vec![
            build_use("Run", "class:cs:B", Some("Go"), SystemUseKind::Calls),
            build_use("Run", "table:t1", None, SystemUseKind::Reads),
        ],
    );
    let second = build_class(
        "cs:B",
        "B.cs",
        vec![
            build_use("Go", "class:cs:A", Some("Run"), SystemUseKind::Calls),
            build_use("Go", "table:t2", None, SystemUseKind::Writes),
        ],
    );
    let job = build_entry(EntrypointKind::Job, "A.Run", "cs:A", "Run");

    build_backend_map(vec![first, second], vec![job])
}
