mod sql_operation;
mod table_access;

pub use sql_operation::SqlOperation;
pub use table_access::TableAccess;

use std::collections::BTreeSet;
use std::ops::ControlFlow;

use sqlparser::ast::{Statement, visit_relations};
use sqlparser::dialect::MySqlDialect;
use sqlparser::parser::Parser;

const HOLE: &str = "__digua_hole__";
const TABLE_KEYWORDS: [&str; 4] = ["FROM", "JOIN", "INTO", "UPDATE"];

#[must_use]
pub fn parse_table_accesses(sql: &str) -> Vec<TableAccess> {
    let prepared = rewrite_list_parameters(sql);
    let accesses: BTreeSet<TableAccess> = match Parser::parse_sql(&MySqlDialect {}, &prepared) {
        Ok(statements) => statements
            .iter()
            .flat_map(collect_statement_accesses)
            .collect(),
        Err(_) => collect_keyword_accesses(&prepared).into_iter().collect(),
    };

    accesses.into_iter().collect()
}

fn rewrite_list_parameters(sql: &str) -> String {
    let words: Vec<&str> = sql.split_whitespace().collect();
    let mut rewritten: Vec<String> = Vec::with_capacity(words.len());

    for (position, word) in words.iter().enumerate() {
        let follows_in = position > 0 && words[position - 1].eq_ignore_ascii_case("IN");

        rewritten.push(if follows_in && word.starts_with('@') {
            wrap_list_parameter(word)
        } else {
            (*word).to_owned()
        });
    }

    rewritten.join(" ")
}

fn wrap_list_parameter(word: &str) -> String {
    let name_length = word
        .char_indices()
        .skip(1)
        .find(|(_, character)| !character.is_alphanumeric() && *character != '_')
        .map_or(word.len(), |(index, _)| index);
    let (name, rest) = word.split_at(name_length);

    format!("({name}){rest}")
}

fn collect_statement_accesses(statement: &Statement) -> Vec<TableAccess> {
    let statement_text = statement.to_string();
    let leading_keyword = statement_text.split_whitespace().next().unwrap_or_default();
    let operation = SqlOperation::classify(leading_keyword);
    let mut tables: Vec<String> = Vec::new();

    let _ = visit_relations(statement, |relation| {
        let relation_name = relation.to_string();

        tables.push(normalize_table_name(&relation_name));

        ControlFlow::<()>::Continue(())
    });

    tables
        .into_iter()
        .enumerate()
        .map(|(position, table)| TableAccess {
            table,
            operation: if position == 0 {
                operation
            } else {
                SqlOperation::Select
            },
            heuristic: false,
        })
        .collect()
}

fn collect_keyword_accesses(sql: &str) -> Vec<TableAccess> {
    let words: Vec<&str> = sql
        .split(|character: char| character.is_whitespace() || "(),;".contains(character))
        .filter(|word| !word.is_empty())
        .collect();
    let statement_operation = SqlOperation::classify(words.first().copied().unwrap_or_default());

    words
        .windows(2)
        .enumerate()
        .filter(|(_, pair)| {
            TABLE_KEYWORDS
                .iter()
                .any(|keyword| pair[0].eq_ignore_ascii_case(keyword))
        })
        .map(|(position, pair)| TableAccess {
            table: normalize_table_name(pair[1]),
            operation: classify_keyword_target(pair[0], position, statement_operation),
            heuristic: true,
        })
        .collect()
}

fn classify_keyword_target(
    keyword: &str,
    position: usize,
    statement_operation: SqlOperation,
) -> SqlOperation {
    let is_statement_target = position <= 2 && statement_operation != SqlOperation::Select;

    if keyword.eq_ignore_ascii_case("JOIN") || !is_statement_target {
        return SqlOperation::Select;
    }

    statement_operation
}

fn normalize_table_name(name: &str) -> String {
    name.replace(['`', '"'], "").replace(HOLE, "*")
}
