use serde::Serialize;

use crate::impact::ApiPath;

/// 一個前端頁面入口與它打的所有 API，依 API 的路由排序。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PageRoute {
    pub page_id: String,
    pub route: String,
    pub api_paths: Vec<ApiPath>,
}
