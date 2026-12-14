use std::path::PathBuf;

use crate::change_request::ChangeRequest;

/// 起始頁模式下 viewer 正在看的報告：資料夾、給人看的標題、分析的是哪個 repo、比的是哪兩個 branch。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenedReport {
    pub folder: PathBuf,
    pub title: String,
    pub repository: PathBuf,
    pub change: Option<ChangeRequest>,
}
