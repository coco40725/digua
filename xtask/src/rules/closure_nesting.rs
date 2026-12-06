use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "closure_nesting";
const MAX_ENCLOSING_CLOSURES: usize = 1;

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter(is_counted_closure)
        .filter(|closure| count_enclosing_closures(closure) > MAX_ENCLOSING_CLOSURES)
        .map(|closure| {
            Violation::new(
                RULE,
                source.locate_node_line(&closure),
                "跨行的 closure 最多疊兩層，第三層抽成有名字的函式".to_owned(),
            )
        })
        .collect()
}

fn count_enclosing_closures(closure: &SyntaxNode) -> usize {
    closure
        .ancestors()
        .skip(1)
        .take_while(|ancestor| !ast::Fn::can_cast(ancestor.kind()))
        .filter(is_counted_closure)
        .count()
}

fn is_counted_closure(node: &SyntaxNode) -> bool {
    let is_closure = ast::ClosureExpr::can_cast(node.kind());
    let is_multiline = node.text().contains_char('\n');
    let is_assigned = node
        .parent()
        .is_some_and(|parent| ast::LetStmt::can_cast(parent.kind()));

    is_closure && is_multiline && !is_assigned
}
