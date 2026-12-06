use ra_ap_syntax::ast::{self, HasAttrs, HasName};
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::source_kind::SourceKind;
use crate::violation::Violation;

const RULE: &str = "statement_count";
const MAX_PRODUCTION_STATEMENTS: usize = 15;
const MAX_TEST_STATEMENTS: usize = 20;

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter_map(ast::Fn::cast)
        .filter_map(|function| report_long_function(source, &function))
        .collect()
}

fn report_long_function(source: &ParsedSource, function: &ast::Fn) -> Option<Violation> {
    let body = function.body()?;
    let statement_count = count_statements(function, body.syntax());
    let limit = resolve_limit(source.kind, function);

    if statement_count <= limit {
        return None;
    }

    let message = format!(
        "函式最多 {limit} 個陳述式，這裡有 {statement_count} 個；上層只排步驟，每一步抽成有名字的函式"
    );

    let line = source.locate_node_line(function.name()?.syntax());

    Some(Violation::new(RULE, line, message))
}

fn count_statements(function: &ast::Fn, body: &SyntaxNode) -> usize {
    body.descendants()
        .filter_map(ast::StmtList::cast)
        .filter(|statement_list| is_owned_by(function, statement_list.syntax()))
        .map(|statement_list| count_list_statements(&statement_list))
        .sum()
}

fn count_list_statements(statement_list: &ast::StmtList) -> usize {
    let statements = statement_list
        .statements()
        .filter(|statement| !matches!(statement, ast::Stmt::Item(_)))
        .count();
    let tail = usize::from(statement_list.tail_expr().is_some());

    statements + tail
}

fn is_owned_by(function: &ast::Fn, node: &SyntaxNode) -> bool {
    node.ancestors().find_map(ast::Fn::cast).as_ref() == Some(function)
}

fn resolve_limit(kind: SourceKind, function: &ast::Fn) -> usize {
    let has_test_attribute = function
        .attrs()
        .any(|attribute| attribute.simple_name().is_some_and(|name| name == "test"));

    if kind == SourceKind::Test || has_test_attribute {
        return MAX_TEST_STATEMENTS;
    }

    MAX_PRODUCTION_STATEMENTS
}
