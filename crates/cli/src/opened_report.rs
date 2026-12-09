use std::path::PathBuf;

/// 起始頁模式下 viewer 正在看的報告：資料夾與給人看的標題。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenedReport {
    pub folder: PathBuf,
    pub title: String,
}
