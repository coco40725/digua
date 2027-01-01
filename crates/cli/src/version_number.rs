use std::fmt;

/// 版本號的前三段數字，拿來比新舊；`v20.11.1`、`8.0.100`、`0.3.0-ci` 都讀得懂，後面的標記不看。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct VersionNumber {
    pub major: u64,
    pub minor: u64,
    pub patch: u64,
}

impl VersionNumber {
    pub const fn new(major: u64, minor: u64, patch: u64) -> Self {
        Self {
            major,
            minor,
            patch,
        }
    }

    pub fn parse(text: &str) -> Option<Self> {
        let unprefixed = text.trim().trim_start_matches('v');
        let numbers = unprefixed.split(['-', '+', ' ']).next()?;
        let mut parts = numbers.split('.').map(str::parse::<u64>);
        let major = parts.next()?.ok()?;
        let minor = parts.next().unwrap_or(Ok(0)).ok()?;
        let patch = parts.next().unwrap_or(Ok(0)).ok()?;

        Some(Self::new(major, minor, patch))
    }
}

impl fmt::Display for VersionNumber {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}.{}.{}", self.major, self.minor, self.patch)
    }
}

/// 不是規則：計算細節
#[cfg(test)]
mod calculation_tests {
    use super::*;

    #[test]
    fn prefixes_and_suffixes_are_ignored() {
        assert_eq!(
            VersionNumber::parse("v20.11.1"),
            Some(VersionNumber::new(20, 11, 1))
        );
        assert_eq!(
            VersionNumber::parse("10.0.100-preview.1"),
            Some(VersionNumber::new(10, 0, 100))
        );
        assert_eq!(
            VersionNumber::parse("0.3.0\n"),
            Some(VersionNumber::new(0, 3, 0))
        );
        assert_eq!(VersionNumber::parse("not a version"), None);
    }

    #[test]
    fn versions_compare_by_number_not_by_text() {
        let feature_band = VersionNumber::parse("8.0.100").unwrap();
        let older_band = VersionNumber::parse("8.0.99").unwrap();
        let next_major = VersionNumber::parse("10.0.0").unwrap();

        assert!(feature_band > older_band);
        assert!(next_major > feature_band);
    }
}
