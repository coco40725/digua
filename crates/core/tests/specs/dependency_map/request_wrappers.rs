//! 功能：相依地圖
//! 規則：前端經過包裝函式打 API 時，連到後端的線從包裝函式所在的資料夾出發

use digua_core::schema::{
    EdgeKind, EntrypointKind, OutboundRequest, ProjectEntry, ProjectStatus, RequestTarget,
};

use crate::fixtures::dependency_types::{
    build_frontend_symbol, build_located, build_map, build_project, list_root_edges,
};
use crate::support::{build_edge, build_snapshot, build_typed_entrypoint};

/// platform 用 api 資料夾的 `apiFetch` 打後端，畫成 platform 連到 api、api 連到後端，platform 不直接連後端
#[test]
fn a_request_sent_through_a_wrapper_leaves_from_the_wrapper_unit() {
    const FETCH_SESSION: &str = "ts:web/src/platform/session.ts:fetchSession";
    const API_FETCH: &str = "ts:web/src/api/client.ts:apiFetch";
    const ME: &str = "cs:Ims.Api:M:Ims.Api.Auth.AuthController.Me";

    let mut me = build_located(ME, "AuthController.Me", "Ims.Api/Auth/AuthController.cs");

    me.entrypoint = build_typed_entrypoint(ME, "GET /api/auth/me", EntrypointKind::Http).entrypoint;

    let mut snapshot = build_snapshot(
        vec![
            build_frontend_symbol(FETCH_SESSION),
            build_frontend_symbol(API_FETCH),
            me,
        ],
        vec![build_edge(FETCH_SESSION, API_FETCH, EdgeKind::Calls)],
    );

    snapshot.projects = vec![
        build_project("Ims.Api"),
        ProjectEntry {
            path: "web/tsconfig.json".to_owned(),
            assembly: None,
            status: ProjectStatus::Analyzed,
            reason: None,
            references: Vec::new(),
        },
    ];
    snapshot.outbound_requests = vec![OutboundRequest {
        from: FETCH_SESSION.to_owned(),
        target: RequestTarget::Http {
            method: "GET".to_owned(),
            path: "/api/auth/me".to_owned(),
        },
        speculative: false,
        evidence: None,
        via: Some(API_FETCH.to_owned()),
    }];

    let root_edges = list_root_edges(&build_map(&snapshot));

    assert!(
        root_edges.contains(&"frontend:api > backend:Ims.Api".to_owned()),
        "{root_edges:?}"
    );
    assert!(
        root_edges.contains(&"frontend:platform > frontend:api".to_owned()),
        "{root_edges:?}"
    );
    assert!(
        !root_edges.contains(&"frontend:platform > backend:Ims.Api".to_owned()),
        "{root_edges:?}"
    );
}
