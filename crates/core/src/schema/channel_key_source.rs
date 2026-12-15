use serde::{Deserialize, Serialize};

/// key 怎麼讀出來的：字面值、樣板、常數、key 函式、參數、讀不出來、函式庫包裝。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ChannelKeySource {
    Literal,
    Template,
    Constant,
    KeyFunction,
    Parameter,
    Dynamic,
    Library,
}
