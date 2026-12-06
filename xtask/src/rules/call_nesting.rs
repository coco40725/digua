use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "call_nesting";
const MAX_ENCLOSING_CALLS: usize = 1;

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter(|node| is_counted_call(node) && count_enclosing_calls(node) > MAX_ENCLOSING_CALLS)
        .map(|node| {
            Violation::new(
                RULE,
                source.locate_node_line(&node),
                "呼叫最多疊兩層，中間結果先取名字".to_owned(),
            )
        })
        .collect()
}

fn count_enclosing_calls(node: &SyntaxNode) -> usize {
    node.ancestors()
        .skip(1)
        .take_while(|ancestor| !is_counting_boundary(ancestor))
        .filter(|ancestor| ast::ArgList::can_cast(ancestor.kind()))
        .filter(|argument_list| {
            argument_list
                .parent()
                .is_some_and(|call| is_counted_call(&call))
        })
        .count()
}

fn is_counting_boundary(node: &SyntaxNode) -> bool {
    ast::ClosureExpr::can_cast(node.kind()) || ast::Fn::can_cast(node.kind())
}

fn is_counted_call(node: &SyntaxNode) -> bool {
    if ast::MethodCallExpr::can_cast(node.kind()) {
        return true;
    }

    let Some(call) = ast::CallExpr::cast(node.clone()) else {
        return false;
    };

    !is_constructor(&call)
}

fn is_constructor(call: &ast::CallExpr) -> bool {
    let Some(ast::Expr::PathExpr(path_expression)) = call.expr() else {
        return false;
    };
    let Some(last_segment) = path_expression
        .path()
        .and_then(|path| path.segment())
        .and_then(|segment| segment.name_ref())
    else {
        return false;
    };
    let name = last_segment.text();

    name == "new" || name.starts_with(char::is_uppercase)
}
