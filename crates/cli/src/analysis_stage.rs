/// 分析跑到哪一步：抓 branch、找共同起點、讀兩個版本的程式、整理報告。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AnalysisStage {
    Fetch,
    Resolve,
    ExtractBase,
    ExtractHead,
    Compose,
}

impl AnalysisStage {
    pub fn key(self) -> &'static str {
        match self {
            Self::Fetch => "fetch",
            Self::Resolve => "resolve",
            Self::ExtractBase => "extract_base",
            Self::ExtractHead => "extract_head",
            Self::Compose => "compose",
        }
    }
}
