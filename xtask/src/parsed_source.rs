use ra_ap_syntax::{AstNode, Edition, SourceFile, SyntaxNode};

use crate::line_index::LineIndex;
use crate::source_kind::SourceKind;

/// 一個解析好的 Rust 原始檔，連同它的路徑、種類與行號對照。
pub struct ParsedSource {
    pub relative_path: String,
    pub text: String,
    pub kind: SourceKind,
    pub file: SourceFile,
    pub lines: LineIndex,
}

impl ParsedSource {
    #[must_use]
    pub fn parse(relative_path: &str, text: &str) -> Self {
        let file = SourceFile::parse(text, Edition::Edition2024).tree();

        Self {
            relative_path: relative_path.to_owned(),
            text: text.to_owned(),
            kind: SourceKind::detect(relative_path),
            file,
            lines: LineIndex::new(text),
        }
    }

    #[must_use]
    pub fn locate_node_line(&self, node: &SyntaxNode) -> usize {
        let offset = usize::from(node.text_range().start());

        self.lines.locate_line(offset)
    }

    #[must_use]
    pub fn root(&self) -> SyntaxNode {
        self.file.syntax().clone()
    }
}
