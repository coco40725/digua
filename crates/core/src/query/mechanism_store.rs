use serde::Serialize;

use crate::schema::ChannelOperation;

/// 一個 symbol 直接對儲存通道做的事。
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct MechanismStore {
    pub op: ChannelOperation,
    pub channel: String,
}
