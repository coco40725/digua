/// 讀一個版本裡的子步驟：取出這個版本的檔案，或跑某一種語言的 extractor。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExtractStep {
    Export,
    Csharp,
    Typescript,
}

impl ExtractStep {
    pub fn key(self) -> &'static str {
        match self {
            Self::Export => "export",
            Self::Csharp => "csharp",
            Self::Typescript => "typescript",
        }
    }
}
