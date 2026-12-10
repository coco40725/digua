use crate::schema::ExternalCall;
use crate::view::review::ReviewChange;

/// 組審查單元需要的東西：影響報告、合併過的改動、圖，以及沒被接到後端的外部呼叫。
pub struct UnitSources {
    pub review_changes: Vec<ReviewChange>,
    pub external_calls: Vec<ExternalCall>,
}
