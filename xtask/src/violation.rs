/// 一條規則在某一行找到的違規。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Violation {
    pub rule: String,
    pub line: usize,
    pub message: String,
}

impl Violation {
    #[must_use]
    pub fn new(rule: &str, line: usize, message: String) -> Self {
        Self {
            rule: rule.to_owned(),
            line,
            message,
        }
    }
}
