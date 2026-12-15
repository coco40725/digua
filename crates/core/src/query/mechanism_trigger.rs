use serde::Serialize;

use crate::query::{MechanismStep, MechanismTouch};

/// 一個監聽或檢查的地方，和觸發之後一路呼叫到儲存、API 或機制其他點的樹；
/// 樹根是事件觸發時呼叫的函式，沒認出來的話是監聽的 symbol 自己。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismTrigger {
    pub touch: MechanismTouch,
    pub flows: Vec<MechanismStep>,
}
