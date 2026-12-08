use serde::{Deserialize, Serialize};

use crate::query::NoteTarget;

/// agent 或人寫在畫面上的一則筆記。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    pub target: NoteTarget,
    pub text: String,
    pub author: String,
    pub created_at: String,
}
