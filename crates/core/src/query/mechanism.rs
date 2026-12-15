use serde::Serialize;

use crate::query::{
    MechanismBreak, MechanismChannel, MechanismStart, MechanismTest, MechanismTrigger,
    MechanismWriter,
};

/// 從起點長出來的機制：用到的通道、觸發後做什麼、誰會寫進來、symbol 起點的上下游、
/// 靜態讀不準的地方，以及碰到它的測試。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Mechanism {
    pub channels: Vec<MechanismChannel>,
    pub triggers: Vec<MechanismTrigger>,
    pub writers: Vec<MechanismWriter>,
    pub starts: Vec<MechanismStart>,
    pub breaks: Vec<MechanismBreak>,
    pub tests: Vec<MechanismTest>,
}
