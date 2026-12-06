use ra_ap_syntax::ast::{self, HasAttrs, HasName};
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::verbs::{PREPOSITIONS, VAGUE_TYPE_WORDS, VERBS};
use crate::violation::Violation;

const RULE: &str = "function_naming";

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let root = source.root();
    let mut violations: Vec<Violation> = root
        .descendants()
        .filter_map(ast::Fn::cast)
        .filter(|function| !is_exempt(function))
        .filter_map(|function| report_function_name(source, &function))
        .collect();

    violations.extend(
        root.descendants()
            .filter_map(|node| report_type_name(source, &node)),
    );

    violations
}

fn is_exempt(function: &ast::Fn) -> bool {
    let is_test = function
        .attrs()
        .any(|attribute| attribute.simple_name().is_some_and(|name| name == "test"));
    let is_trait_implementation = function
        .syntax()
        .ancestors()
        .find_map(ast::Impl::cast)
        .is_some_and(|implementation| implementation.trait_().is_some());

    is_test || is_trait_implementation || is_getter(function)
}

fn is_getter(function: &ast::Fn) -> bool {
    let Some(parameters) = function.param_list() else {
        return false;
    };

    parameters.self_param().is_some() && parameters.params().next().is_none()
}

fn report_function_name(source: &ParsedSource, function: &ast::Fn) -> Option<Violation> {
    let function_name = function.name()?;
    let name = function_name.text().to_string();
    let words: Vec<&str> = name.split('_').collect();
    let first_word = words.first().copied().unwrap_or_default();
    let line = source.locate_node_line(function_name.syntax());

    if !VERBS.contains(&first_word) {
        let message = format!("函式名 `{name}` 要用動詞開頭；新的動詞加進 xtask/src/verbs.rs");

        return Some(Violation::new(RULE, line, message));
    }

    let preposition = words
        .iter()
        .skip(1)
        .find(|word| PREPOSITIONS.contains(word))?;
    let message = format!("函式名 `{name}` 不夾介系詞 `{preposition}`");

    Some(Violation::new(RULE, line, message))
}

fn report_type_name(source: &ParsedSource, node: &SyntaxNode) -> Option<Violation> {
    let type_name = match_type_item(node)?;
    let name = type_name.text().to_string();
    let words = split_camel_case(&name);
    let vague_word = VAGUE_TYPE_WORDS
        .iter()
        .find(|vague_word| words.iter().any(|word| word == *vague_word))?;
    let message = format!("型別名 `{name}` 不用籠統的字 `{vague_word}`，改成講它裝什麼");

    Some(Violation::new(
        RULE,
        source.locate_node_line(type_name.syntax()),
        message,
    ))
}

fn match_type_item(node: &SyntaxNode) -> Option<ast::Name> {
    if let Some(item) = ast::Struct::cast(node.clone()) {
        return item.name();
    }

    if let Some(item) = ast::Enum::cast(node.clone()) {
        return item.name();
    }

    ast::Trait::cast(node.clone()).and_then(|item| item.name())
}

fn split_camel_case(name: &str) -> Vec<String> {
    let mut words: Vec<String> = Vec::new();

    for character in name.chars() {
        if character.is_uppercase() || words.is_empty() {
            words.push(String::new());
        }

        words
            .last_mut()
            .into_iter()
            .for_each(|word| word.push(character));
    }

    words
}
