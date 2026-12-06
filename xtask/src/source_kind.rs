/// 原始碼是正式程式還是測試，決定陳述式上限與檔案行數規則。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SourceKind {
    Production,
    Test,
}

impl SourceKind {
    #[must_use]
    pub fn detect(relative_path: &str) -> Self {
        if relative_path.contains("/tests/") {
            return Self::Test;
        }

        Self::Production
    }
}
