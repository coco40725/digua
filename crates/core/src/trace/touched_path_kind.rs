use serde::{Deserialize, Serialize};

/// 被碰到的路徑是哪一種：頁面打的一支 API、頁面上不打 API 的畫面、沒有頁面呼叫的後端入口。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TouchedPathKind {
    Api,
    Screen,
    Entry,
}
