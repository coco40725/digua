/// 把位元組位置換成從 1 起算的行號。
pub struct LineIndex {
    newline_offsets: Vec<usize>,
}

impl LineIndex {
    #[must_use]
    pub fn new(text: &str) -> Self {
        let newline_offsets = text.match_indices('\n').map(|(offset, _)| offset).collect();

        Self { newline_offsets }
    }

    #[must_use]
    pub fn locate_line(&self, offset: usize) -> usize {
        let preceding_newlines = self
            .newline_offsets
            .partition_point(|newline| *newline < offset);

        preceding_newlines + 1
    }
}
