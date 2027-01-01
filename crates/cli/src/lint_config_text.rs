use digua_core::view::architecture::RuleSeverity;
use serde_json::Value;

const CORE_RULE_PREFIX: &str = "eslint/";

pub fn list_rule_blocks(document: &Value) -> Vec<(Vec<String>, &Value)> {
    let root = (Vec::new(), &document["rules"]);
    let overrides = document["overrides"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|block| (list_files(&block["files"]), &block["rules"]));

    std::iter::once(root).chain(overrides).collect()
}

pub fn parse_lint_document(text: &str) -> Option<Value> {
    serde_json::from_str::<Value>(&strip_json_extras(text)).ok()
}

pub fn parse_script_value(literal: &str) -> Option<Value> {
    serde_json::from_str::<Value>(&convert_script_literal(literal)).ok()
}

pub fn strip_core_prefix(name: &str) -> &str {
    name.strip_prefix(CORE_RULE_PREFIX).unwrap_or(name)
}

pub fn parse_severity(value: &Value) -> Option<RuleSeverity> {
    let level = value
        .as_array()
        .and_then(|entries| entries.first())
        .unwrap_or(value);

    match level {
        Value::String(text) => parse_severity_name(text),
        Value::Number(number) => match number.as_u64()? {
            0 => Some(RuleSeverity::Off),
            1 => Some(RuleSeverity::Warn),
            _ => Some(RuleSeverity::Error),
        },
        _ => None,
    }
}

fn parse_severity_name(text: &str) -> Option<RuleSeverity> {
    match text {
        "error" | "deny" => Some(RuleSeverity::Error),
        "warn" | "warning" => Some(RuleSeverity::Warn),
        "off" | "allow" => Some(RuleSeverity::Off),
        _ => None,
    }
}

pub fn list_files(files: &Value) -> Vec<String> {
    match files {
        Value::String(pattern) => vec![pattern.clone()],
        Value::Array(patterns) => patterns
            .iter()
            .filter_map(Value::as_str)
            .map(str::to_owned)
            .collect(),
        _ => Vec::new(),
    }
}

/// 規則名稱後面的字面值，各自附上名稱寫在文字裡的位置。
pub fn find_script_values(text: &str, name: &str) -> Vec<(usize, String)> {
    let quoted_ends = ["'", "\""].iter().flat_map(|quote| {
        let quoted = format!("{quote}{name}{quote}");

        text.match_indices(&quoted)
            .map(|(start, _)| (start, start + quoted.len()))
            .collect::<Vec<(usize, usize)>>()
    });
    let bare_ends = text
        .match_indices(name)
        .filter(|(start, _)| is_bare_key_start(text, *start))
        .map(|(start, _)| (start, start + name.len()));

    quoted_ends
        .chain(bare_ends)
        .filter_map(|(start, after_name)| {
            let literal = read_script_value(text.get(after_name..)?)?;

            Some((start, literal))
        })
        .collect()
}

fn is_bare_key_start(text: &str, start: usize) -> bool {
    let previous = text[..start].chars().next_back();

    !previous.is_some_and(|character| {
        character.is_ascii_alphanumeric() || matches!(character, '_' | '-' | '/' | '\'' | '"' | '.')
    })
}

pub fn read_script_value(rest: &str) -> Option<String> {
    let value = rest.trim_start().strip_prefix(':')?.trim_start();
    let first = value.chars().next()?;

    if first == '[' {
        return read_bracketed(value);
    }

    let end = value.find([',', '}', '\n']).unwrap_or(value.len());

    Some(value[..end].trim().to_owned())
}

fn read_bracketed(value: &str) -> Option<String> {
    let mut depth = 0usize;

    for (index, character) in value.char_indices() {
        depth = match character {
            '[' | '{' => depth + 1,
            ']' | '}' => depth.checked_sub(1)?,
            _ => depth,
        };

        if depth == 0 {
            return Some(value[..=index].to_owned());
        }
    }

    None
}

fn convert_script_literal(literal: &str) -> String {
    let double_quoted = literal.replace('\'', "\"");
    let mut converted = String::new();
    let mut word = String::new();

    for character in double_quoted.chars() {
        if character.is_ascii_alphanumeric() || character == '_' || character == '"' {
            word.push(character);

            continue;
        }

        converted.push_str(&format_bare_key(&word, character));
        word.clear();
        converted.push(character);
    }

    converted.push_str(&word);

    strip_json_extras(&converted)
}

fn format_bare_key(word: &str, next: char) -> String {
    let is_bare_key = next == ':'
        && !word.is_empty()
        && !word.starts_with('"')
        && word
            .chars()
            .next()
            .is_some_and(|first| first.is_ascii_alphabetic());

    if is_bare_key {
        format!("\"{word}\"")
    } else {
        word.to_owned()
    }
}

fn strip_json_extras(text: &str) -> String {
    let without_comments = strip_json_comments(text);

    remove_trailing_commas(&without_comments)
}

fn strip_json_comments(text: &str) -> String {
    let mut kept = String::new();
    let mut characters = text.chars().peekable();
    let mut in_string = false;

    while let Some(character) = characters.next() {
        if in_string {
            in_string = advance_string(character, &mut characters, &mut kept);

            continue;
        }

        if character == '/' && remove_comment(&mut characters) {
            continue;
        }

        in_string = character == '"';
        kept.push(character);
    }

    kept
}

fn advance_string(
    character: char,
    characters: &mut std::iter::Peekable<std::str::Chars<'_>>,
    kept: &mut String,
) -> bool {
    kept.push(character);

    if character == '\\' {
        kept.extend(characters.next());

        return true;
    }

    character != '"'
}

fn remove_comment(characters: &mut std::iter::Peekable<std::str::Chars<'_>>) -> bool {
    match characters.peek() {
        Some('/') => {
            characters.find(|next| *next == '\n');

            true
        }
        Some('*') => {
            characters.next();
            remove_block_comment(characters);

            true
        }
        _ => false,
    }
}

fn remove_block_comment(characters: &mut std::iter::Peekable<std::str::Chars<'_>>) {
    let mut previous = ' ';

    for character in characters.by_ref() {
        if previous == '*' && character == '/' {
            return;
        }

        previous = character;
    }
}

fn remove_trailing_commas(text: &str) -> String {
    let characters: Vec<char> = text.chars().collect();

    characters
        .iter()
        .enumerate()
        .filter(|(index, character)| **character != ',' || !is_before_closer(&characters, *index))
        .map(|(_, character)| *character)
        .collect()
}

fn is_before_closer(characters: &[char], comma_index: usize) -> bool {
    characters
        .iter()
        .skip(comma_index + 1)
        .find(|character| !character.is_whitespace())
        .is_some_and(|next| *next == '}' || *next == ']')
}
