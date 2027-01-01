//! 功能：追出改動影響到哪裡
//! 規則：後端改動追到入口後，只順著前端請求繼續追到頁面

use digua_core::schema::EdgeKind;

use crate::fixtures::impact::trace_backend_change;
use crate::support;
use crate::support::{build_edge, build_entrypoint, build_symbol};

/// 改了訂單服務，`PUT /orders/{id}` 和送出這個請求的 `/orders` 頁面都列出來
#[test]
fn backend_change_reaches_the_frontend_page_through_a_request() {
    let report = trace_backend_change(
        build_requesting_page("saveOrder"),
        vec![build_edge("route /orders", "saveOrder", EdgeKind::Renders)],
    );
    let paths: Vec<&Vec<String>> = report.changes[0]
        .entrypoints
        .iter()
        .map(|entrypoint| &entrypoint.path)
        .collect();

    assert_eq!(
        paths,
        [
            &vec!["Controller.Put".to_owned(), "Service.Update".to_owned()],
            &vec![
                "route /orders".to_owned(),
                "saveOrder".to_owned(),
                "Controller.Put".to_owned(),
                "Service.Update".to_owned()
            ],
        ]
    );
}

/// 批次入口直接呼叫了 `PUT /orders/{id}` 的方法，不會因此算受影響
#[test]
fn reached_entrypoint_is_passed_only_through_requests() {
    let report = trace_backend_change(
        vec![
            build_symbol("saveOrder", "same"),
            build_entrypoint("Batch.Run", "POST /batch"),
        ],
        vec![build_edge("Batch.Run", "Controller.Put", EdgeKind::Calls)],
    );
    let routes: Vec<&str> = report.changes[0]
        .entrypoints
        .iter()
        .map(|entrypoint| entrypoint.route.as_str())
        .collect();

    assert_eq!(routes, ["PUT /orders/{id}"]);
}

fn build_requesting_page(request_path: &str) -> Vec<digua_core::schema::Symbol> {
    vec![
        support::build_typed_entrypoint(
            "route /orders",
            "/orders",
            digua_core::schema::EntrypointKind::Page,
        ),
        build_symbol(request_path, "same"),
    ]
}
