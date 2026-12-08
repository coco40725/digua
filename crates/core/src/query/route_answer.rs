use serde::Serialize;

use crate::impact::{BackendTree, PageRoute};

/// 一個頁面打的 API 和每支 API 的後端呼叫樹；或一支 API 的後端呼叫樹。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RouteAnswer {
    Page {
        page: PageRoute,
        trees: Vec<BackendTree>,
    },
    Api {
        tree: BackendTree,
    },
}
