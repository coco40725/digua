const FEATURE_PREFIX: &str = "功能：";
const RULE_PREFIX: &str = "規則：";
const PLAIN_PREFIX: &str = "不是規則：";

/// 測試上面的標註：屬於哪個功能的哪條規則，或說明它不是規則。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SpecLabel {
    Rule { feature: String, rule: String },
    Plain(String),
}

impl SpecLabel {
    #[must_use]
    pub fn parse(lines: &[String]) -> Option<Self> {
        match lines {
            [line] => line
                .strip_prefix(PLAIN_PREFIX)
                .map(|kind| Self::Plain(kind.to_owned())),
            [first, second] => Some(Self::Rule {
                feature: first.strip_prefix(FEATURE_PREFIX)?.to_owned(),
                rule: second.strip_prefix(RULE_PREFIX)?.to_owned(),
            }),
            _ => None,
        }
    }
}
