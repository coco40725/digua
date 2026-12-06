use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "blank_line_steps";

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter_map(ast::StmtList::cast)
        .flat_map(|statement_list| report_statement_list(source, &statement_list))
        .collect()
}

fn report_statement_list(source: &ParsedSource, statement_list: &ast::StmtList) -> Vec<Violation> {
    let mut steps: Vec<SyntaxNode> = statement_list
        .statements()
        .map(|statement| statement.syntax().clone())
        .collect();

    steps.extend(statement_list.tail_expr().map(|tail| tail.syntax().clone()));

    steps
        .windows(2)
        .filter(|pair| {
            needs_blank_line(&pair[0], &pair[1]) && !has_blank_line(source, &pair[0], &pair[1])
        })
        .map(|pair| {
            Violation::new(
                RULE,
                source.locate_node_line(&pair[1]),
                "每一步之間空一行".to_owned(),
            )
        })
        .collect()
}

fn needs_blank_line(previous: &SyntaxNode, next: &SyntaxNode) -> bool {
    let declarations_end = is_declaration(previous) && !is_declaration(next);
    let next_is_tail = ast::Expr::can_cast(next.kind());

    declarations_end || is_control_flow(previous) || is_control_flow(next) || next_is_tail
}

fn is_declaration(node: &SyntaxNode) -> bool {
    ast::LetStmt::can_cast(node.kind())
}

fn is_control_flow(node: &SyntaxNode) -> bool {
    let expression = ast::ExprStmt::cast(node.clone())
        .and_then(|statement| statement.expr())
        .or_else(|| ast::Expr::cast(node.clone()));

    matches!(
        expression,
        Some(
            ast::Expr::IfExpr(_)
                | ast::Expr::ForExpr(_)
                | ast::Expr::WhileExpr(_)
                | ast::Expr::LoopExpr(_)
                | ast::Expr::MatchExpr(_)
                | ast::Expr::ReturnExpr(_)
        )
    )
}

fn has_blank_line(source: &ParsedSource, previous: &SyntaxNode, next: &SyntaxNode) -> bool {
    let gap_start = usize::from(previous.text_range().end());
    let gap_end = usize::from(next.text_range().start());
    let gap = source.text.get(gap_start..gap_end).unwrap_or_default();
    let newline_count = gap.matches('\n').count();

    newline_count == 0 || newline_count >= 2
}
