use std::collections::VecDeque;

/// 終端機最近輸出的位元組，超過上限就丟掉最舊的，重新接上時整段重播。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Scrollback {
    recent_bytes: VecDeque<u8>,
    capacity: usize,
}

impl Scrollback {
    pub fn new(capacity: usize) -> Self {
        Self {
            recent_bytes: VecDeque::with_capacity(capacity),
            capacity,
        }
    }

    pub fn push(&mut self, output: &[u8]) {
        let kept_output = &output[output.len().saturating_sub(self.capacity)..];
        let overflow = (self.recent_bytes.len() + kept_output.len()).saturating_sub(self.capacity);

        self.recent_bytes.drain(..overflow);
        self.recent_bytes.extend(kept_output);
    }

    pub fn clear(&mut self) {
        self.recent_bytes.clear();
    }

    pub fn to_bytes(&self) -> Vec<u8> {
        self.recent_bytes.iter().copied().collect()
    }
}

/// 不是規則：計算細節
#[cfg(test)]
mod calculation_tests {
    use super::*;

    #[test]
    fn the_oldest_bytes_are_dropped_past_the_capacity() {
        let mut scrollback = Scrollback::new(5);

        scrollback.push(b"abc");
        scrollback.push(b"def");

        assert_eq!(scrollback.to_bytes(), b"bcdef");
    }

    #[test]
    fn one_chunk_larger_than_the_capacity_keeps_its_tail() {
        let mut scrollback = Scrollback::new(3);

        scrollback.push(b"a");
        scrollback.push(b"123456");

        assert_eq!(scrollback.to_bytes(), b"456");
    }

    #[test]
    fn clearing_starts_over() {
        let mut scrollback = Scrollback::new(8);

        scrollback.push(b"old");
        scrollback.clear();
        scrollback.push(b"new");

        assert_eq!(scrollback.to_bytes(), b"new");
    }
}
