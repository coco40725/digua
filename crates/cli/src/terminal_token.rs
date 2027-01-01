const TOKEN_BYTES: usize = 32;
const HEX_DIGITS: &[u8; 16] = b"0123456789abcdef";

/// `digua serve` 啟動時產生的隨機字串，終端機的 WebSocket 要帶著它才接受。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TerminalToken {
    hex_digits: String,
}

impl TerminalToken {
    pub fn generate() -> Result<Self, String> {
        let mut random_bytes = [0_u8; TOKEN_BYTES];

        getrandom::fill(&mut random_bytes)
            .map_err(|error| format!("the system gave no random bytes: {error}"))?;

        Ok(Self::new(&random_bytes))
    }

    pub fn new(random_bytes: &[u8]) -> Self {
        let hex_digits = random_bytes
            .iter()
            .flat_map(|byte| [byte >> 4, byte & 0x0f])
            .map(|nibble| char::from(HEX_DIGITS[usize::from(nibble)]))
            .collect();

        Self { hex_digits }
    }

    pub fn as_str(&self) -> &str {
        &self.hex_digits
    }

    pub fn is_equal(&self, candidate: &str) -> bool {
        let expected = self.hex_digits.as_bytes();
        let offered = candidate.as_bytes();
        let differing_bits = expected
            .iter()
            .zip(offered)
            .fold(0_u8, |bits, (left, right)| bits | (left ^ right));

        expected.len() == offered.len() && differing_bits == 0
    }
}

/// 功能：本機伺服器的存取限制
/// 規則：只有 digua 自己的頁面帶對的 token，才能開終端機
#[cfg(test)]
mod page_token_tests {
    use super::*;

    /// 每次產生的 token 都不同
    #[test]
    fn generated_tokens_differ() {
        let first = TerminalToken::generate().unwrap();
        let second = TerminalToken::generate().unwrap();

        assert_eq!(first.as_str().len(), TOKEN_BYTES * 2);
        assert_ne!(first, second);
    }

    /// token 要完全一樣才算對
    #[test]
    fn only_the_exact_token_matches() {
        let token = TerminalToken::new(&[0xab, 0x01]);

        assert_eq!(token.as_str(), "ab01");
        assert!(token.is_equal("ab01"));
        assert!(!token.is_equal("ab02"));
        assert!(!token.is_equal("ab0"));
        assert!(!token.is_equal("ab011"));
        assert!(!token.is_equal(""));
    }
}
