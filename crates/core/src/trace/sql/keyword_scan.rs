use sqlparser::dialect::MySqlDialect;
use sqlparser::tokenizer::{Token, Tokenizer, Word};

use crate::trace::sql::{HOLE, SqlOperation, TableAccess, normalize_table_name};

const TABLE_KEYWORDS: [&str; 4] = ["FROM", "JOIN", "INTO", "UPDATE"];
const QUERY_STARTS: [&str; 2] = ["SELECT", "WITH"];
const UPDATE_SUFFIX_PREVIOUS: [&str; 2] = ["KEY", "FOR"];
const TARGET_MODIFIERS: [&str; 6] = [
    "LOW_PRIORITY",
    "HIGH_PRIORITY",
    "DELAYED",
    "IGNORE",
    "QUICK",
    "ONLY",
];
const NON_TABLE_WORDS: [&str; 12] = [
    "SELECT",
    "WITH",
    "VALUES",
    "VALUE",
    "SET",
    "WHERE",
    "LATERAL",
    "DUAL",
    "UNNEST",
    "ON",
    "AS",
    "JSON_TABLE",
];
const COMMON_TABLE_START: &str = "WITH";
const MAIN_STARTS: [&str; 5] = ["SELECT", "INSERT", "UPDATE", "DELETE", "REPLACE"];
const STATEMENT_TARGET_WORDS: usize = 3;

struct ScanState {
    paren_groups: Vec<bool>,
    previous_word: Option<String>,
    word_position: usize,
}

#[must_use]
pub fn collect_keyword_accesses(sql: &str) -> Vec<TableAccess> {
    let Ok(tokens) = Tokenizer::new(&MySqlDialect {}, sql).tokenize() else {
        return Vec::new();
    };
    let meaningful: Vec<Token> = tokens
        .into_iter()
        .filter(|token| !matches!(token, Token::Whitespace(_)))
        .collect();

    meaningful
        .split(|token| *token == Token::SemiColon)
        .flat_map(|statement_tokens| {
            let main_start = find_main_start(statement_tokens);
            let (common_tables, main_tokens) = statement_tokens.split_at(main_start);

            [common_tables, main_tokens]
        })
        .flat_map(collect_clause_accesses)
        .collect()
}

fn find_main_start(statement_tokens: &[Token]) -> usize {
    if !read_leading_word(statement_tokens).eq_ignore_ascii_case(COMMON_TABLE_START) {
        return 0;
    }

    let mut depth = 0_usize;
    let main_start = statement_tokens.iter().position(|token| {
        match token {
            Token::LParen => depth += 1,
            Token::RParen => depth = depth.saturating_sub(1),
            _ => {}
        }

        depth == 0 && is_word_among(token, &MAIN_STARTS)
    });

    main_start.unwrap_or_default()
}

fn collect_clause_accesses(clause_tokens: &[Token]) -> Vec<TableAccess> {
    let statement_operation = SqlOperation::classify(&read_leading_word(clause_tokens));
    let mut state = ScanState {
        paren_groups: Vec::new(),
        previous_word: None,
        word_position: 0,
    };

    (0..clause_tokens.len())
        .filter_map(|index| {
            read_token_access(clause_tokens, index, &mut state, statement_operation)
        })
        .collect()
}

fn read_leading_word(tokens: &[Token]) -> String {
    match tokens.first() {
        Some(Token::Word(word)) => word.value.clone(),
        _ => String::new(),
    }
}

fn read_token_access(
    tokens: &[Token],
    index: usize,
    state: &mut ScanState,
    statement_operation: SqlOperation,
) -> Option<TableAccess> {
    match &tokens[index] {
        Token::LParen => {
            let is_query_group = is_query_start(tokens.get(index + 1));

            state.paren_groups.push(is_query_group);

            None
        }
        Token::RParen => {
            state.paren_groups.pop();

            None
        }
        Token::Word(word) => {
            let access = read_word_access(tokens, index, word, state, statement_operation);

            state.previous_word = Some(word.value.to_ascii_uppercase());
            state.word_position += 1;

            access
        }
        _ => None,
    }
}

fn read_word_access(
    tokens: &[Token],
    index: usize,
    word: &Word,
    state: &ScanState,
    statement_operation: SqlOperation,
) -> Option<TableAccess> {
    let keyword = find_table_keyword(word)?;

    if !is_table_position(keyword, state) {
        return None;
    }

    let table = read_table_name(tokens, index + 1)?;
    let is_statement_target = state.word_position < STATEMENT_TARGET_WORDS;

    Some(TableAccess {
        table,
        operation: classify_keyword_target(keyword, is_statement_target, statement_operation),
        heuristic: true,
    })
}

fn find_table_keyword(word: &Word) -> Option<&'static str> {
    if word.quote_style.is_some() {
        return None;
    }

    TABLE_KEYWORDS
        .into_iter()
        .find(|keyword| word.value.eq_ignore_ascii_case(keyword))
}

fn is_table_position(keyword: &str, state: &ScanState) -> bool {
    let is_function_argument = keyword == "FROM" && state.paren_groups.last() == Some(&false);
    let is_update_suffix = keyword == "UPDATE"
        && state
            .previous_word
            .as_deref()
            .is_some_and(|previous| UPDATE_SUFFIX_PREVIOUS.contains(&previous));

    !is_function_argument && !is_update_suffix
}

fn is_query_start(token: Option<&Token>) -> bool {
    token.is_some_and(|known_token| is_word_among(known_token, &QUERY_STARTS))
}

fn is_word_among(token: &Token, words: &[&str]) -> bool {
    let Token::Word(word) = token else {
        return false;
    };

    word.quote_style.is_none()
        && words
            .iter()
            .any(|known_word| word.value.eq_ignore_ascii_case(known_word))
}

fn read_table_name(tokens: &[Token], start: usize) -> Option<String> {
    let first_index = (start..tokens.len()).find(|index| !is_target_modifier(&tokens[*index]))?;
    let mut parts: Vec<&Word> = Vec::new();
    let mut index = first_index;

    while let Some(Token::Word(word)) = tokens.get(index) {
        parts.push(word);

        if tokens.get(index + 1) != Some(&Token::Period) {
            break;
        }

        index += 2;
    }

    let is_table = !parts.is_empty() && parts.iter().all(|part| is_table_name_part(part));

    is_table.then(|| format_table_name(&parts))
}

fn is_target_modifier(token: &Token) -> bool {
    is_word_among(token, &TARGET_MODIFIERS)
}

fn is_table_name_part(part: &Word) -> bool {
    if part.value.is_empty() || part.value == HOLE {
        return false;
    }

    if part.quote_style.is_some() {
        return true;
    }

    let is_reserved = NON_TABLE_WORDS
        .iter()
        .any(|reserved| part.value.eq_ignore_ascii_case(reserved));
    let starts_like_identifier = part
        .value
        .starts_with(|character: char| character.is_ascii_alphabetic() || character == '_');
    let is_identifier = part
        .value
        .chars()
        .all(|character| character.is_alphanumeric() || character == '_' || character == '$');

    !is_reserved && starts_like_identifier && is_identifier
}

fn format_table_name(parts: &[&Word]) -> String {
    let names: Vec<&str> = parts.iter().map(|part| part.value.as_str()).collect();

    normalize_table_name(&names.join("."))
}

fn classify_keyword_target(
    keyword: &str,
    is_statement_target: bool,
    statement_operation: SqlOperation,
) -> SqlOperation {
    let targets_statement = is_statement_target && statement_operation != SqlOperation::Select;

    if keyword == "JOIN" || !targets_statement {
        return SqlOperation::Select;
    }

    statement_operation
}
