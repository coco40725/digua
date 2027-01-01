//! 功能：前端請求對到後端 API
//! 規則：後端用萬用路由接剩下的路徑時對得上，但接住全站的萬用路由不算

use crate::fixtures::link::{build_http_request, list_linked_targets};

/// `/files/a/b/c.txt` 接到 `/files/{**path}`
#[test]
fn catch_all_parameter_matches_any_remaining_segments() {
    assert_eq!(
        list_linked_targets(build_http_request("GET", "/files/a/b/c.txt")),
        ["Files.Get"]
    );
}

/// 後端有 `GET /{**path}` 時，`GET /reports` 不會接到它
#[test]
fn root_catch_all_route_does_not_swallow_every_request() {
    assert_eq!(
        list_linked_targets(build_http_request("GET", "/reports")),
        Vec::<String>::new()
    );
}
