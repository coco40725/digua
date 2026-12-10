use serde::Serialize;

/// `digua doctor` 的一項檢查結果：查什麼、是不是必要、過了沒、找到什麼，沒過時怎麼補。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SetupCheck {
    pub id: &'static str,
    pub name: String,
    pub required: bool,
    pub passed: bool,
    pub found: Option<String>,
    pub hint: Option<String>,
}
