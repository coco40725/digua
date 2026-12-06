use ra_ap_syntax::ast::{self, AstToken};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "comments";
const MAX_DOC_LINES: usize = 2;
const MAX_DOC_CHARS: usize = 160;

struct DocBlock {
    first_line: usize,
    last_line: usize,
    line_count: usize,
    char_count: usize,
}

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let comments: Vec<ast::AnyComment> = source
        .root()
        .descendants_with_tokens()
        .filter_map(ra_ap_syntax::NodeOrToken::into_token)
        .filter_map(ast::AnyComment::cast)
        .collect();
    let mut violations: Vec<Violation> = comments
        .iter()
        .filter(|comment| comment.doc_kind().is_none())
        .map(|comment| report_plain_comment(source, comment))
        .collect();
    let doc_blocks = group_doc_blocks(source, &comments);

    violations.extend(doc_blocks.iter().filter_map(report_oversized_doc_block));

    violations
}

fn report_plain_comment(source: &ParsedSource, comment: &ast::AnyComment) -> Violation {
    let offset = usize::from(comment.syntax().text_range().start());

    Violation::new(
        RULE,
        source.lines.locate_line(offset),
        "不寫註解；理由寫進 arc42 第 9、11 章".to_owned(),
    )
}

fn group_doc_blocks(source: &ParsedSource, comments: &[ast::AnyComment]) -> Vec<DocBlock> {
    let mut doc_blocks: Vec<DocBlock> = Vec::new();

    for comment in comments
        .iter()
        .filter(|comment| comment.doc_kind().is_some())
    {
        let offset = usize::from(comment.syntax().text_range().start());
        let line = source.lines.locate_line(offset);
        let char_count = measure_doc_chars(comment);

        match doc_blocks.last_mut() {
            Some(current) if current.last_line + 1 == line => {
                extend_doc_block(current, line, char_count);
            }
            _ => doc_blocks.push(DocBlock {
                first_line: line,
                last_line: line,
                line_count: 1,
                char_count,
            }),
        }
    }

    doc_blocks
}

fn extend_doc_block(current: &mut DocBlock, line: usize, char_count: usize) {
    current.last_line = line;
    current.line_count += 1;
    current.char_count += char_count;
}

fn measure_doc_chars(comment: &ast::AnyComment) -> usize {
    comment.text().trim().chars().count()
}

fn report_oversized_doc_block(doc_block: &DocBlock) -> Option<Violation> {
    if doc_block.line_count <= MAX_DOC_LINES && doc_block.char_count <= MAX_DOC_CHARS {
        return None;
    }

    let message = format!(
        "doc comment 最多 {MAX_DOC_LINES} 行、{MAX_DOC_CHARS} 字，這段 {} 行、{} 字",
        doc_block.line_count, doc_block.char_count
    );

    Some(Violation::new(RULE, doc_block.first_line, message))
}
