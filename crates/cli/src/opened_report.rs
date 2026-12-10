use std::path::PathBuf;

/// 起始頁模式下 viewer 正在看的報告：資料夾、給人看的標題、分析的是哪個 repo。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenedReport {
    pub folder: PathBuf,
    pub title: String,
    pub repository: PathBuf,
}
