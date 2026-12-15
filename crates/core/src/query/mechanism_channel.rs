use serde::Serialize;

use crate::query::MechanismTouch;
use crate::schema::ChannelKind;

/// 機制用到的一個通道和碰到它的每個地方。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MechanismChannel {
    pub kind: ChannelKind,
    pub channel: String,
    pub touches: Vec<MechanismTouch>,
}
