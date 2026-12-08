use serde::{Deserialize, Serialize};

/// 邊的種類：呼叫、引用一個值、介面方法到實作、基底方法到覆寫、元件畫出子元件、前端請求後端入口。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum EdgeKind {
    Calls,
    References,
    Implements,
    Overrides,
    Renders,
    Requests,
}
