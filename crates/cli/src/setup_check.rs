use serde::Serialize;

/// `digua doctor` 列的一項：找到什麼、拿來做什麼，沒找到時怎麼裝；不判斷過或不過。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SetupCheck {
    pub id: &'static str,
    pub name: String,
    pub available: bool,
    pub found: Option<String>,
    pub purpose: String,
    pub hint: Option<String>,
}
