use digua_core::view::architecture::{
    ComplexityMetric, ComplexityRule, RuleSeverity, SystemRegion,
};
use serde_json::Value;

const LINT_RULES: &[(&str, ComplexityMetric, u32)] = &[
    ("complexity", ComplexityMetric::Cyclomatic, 20),
    (
        "sonarjs/cognitive-complexity",
        ComplexityMetric::Cognitive,
        15,
    ),
    ("max-depth", ComplexityMetric::Depth, 4),
    ("max-statements", ComplexityMetric::Statements, 10),
    (
        "max-lines-per-function",
        ComplexityMetric::FunctionLines,
        50,
    ),
    ("max-lines", ComplexityMetric::FileLines, 300),
    ("max-params", ComplexityMetric::Params, 3),
];
const CORE_RULE_PREFIX: &str = "eslint/";
const THRESHOLD_KEYS: [&str; 2] = ["max", "maximum"];

pub fn parse_lint_json((tool, config): (&str, &str), text: &str) -> Vec<ComplexityRule> {
    let Ok(document) = serde_json::from_str::<Value>(&strip_json_extras(text)) else {
        return Vec::new();
    };
    let root_rules = list_rule_entries(&document["rules"], &[], (tool, config));
    let override_rules = document["overrides"]
        .as_array()
        .into_iter()
        .flatten()
        .flat_map(|block| {
            let files = list_files(&block["files"]);

            list_rule_entries(&block["rules"], &files, (tool, config))
        });

    root_rules.into_iter().chain(override_rules).collect()
}

pub fn parse_lint_script((tool, config): (&str, &str), text: &str) -> Vec<ComplexityRule> {
    LINT_RULES
        .iter()
        .flat_map(|(name, _, _)| find_script_values(text, name))
        .filter_map(|(name, literal)| {
            let value = serde_json::from_str::<Value>(&convert_script_literal(&literal)).ok()?;

            create_rule((tool, config), (&name, &value), &[])
        })
        .collect()
}

fn list_rule_entries(rules: &Value, files: &[String], source: (&str, &str)) -> Vec<ComplexityRule> {
    rules
        .as_object()
        .into_iter()
        .flatten()
        .filter_map(|(name, value)| create_rule(source, (name, value), files))
        .collect()
}

fn create_rule(
    (tool, config): (&str, &str),
    (name, value): (&str, &Value),
    files: &[String],
) -> Option<ComplexityRule> {
    let rule = name.strip_prefix(CORE_RULE_PREFIX).unwrap_or(name);
    let (_, metric, default) = LINT_RULES.iter().find(|(known, _, _)| *known == rule)?;
    let severity = parse_severity(value)?;
    let threshold = (severity != RuleSeverity::Off).then(|| parse_threshold(value));

    if severity == RuleSeverity::Off && files.is_empty() {
        return None;
    }

    Some(ComplexityRule {
        region: SystemRegion::Frontend,
        tool: tool.to_owned(),
        config: config.to_owned(),
        rule: rule.to_owned(),
        metric: *metric,
        severity,
        threshold: threshold.map(|found| found.unwrap_or(*default)),
        default_threshold: threshold.is_some_and(|found| found.is_none()),
        files: files.to_vec(),
    })
}

fn parse_severity(value: &Value) -> Option<RuleSeverity> {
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

fn parse_threshold(value: &Value) -> Option<u32> {
    let option = value.as_array()?.get(1)?;
    let number = match option {
        Value::Object(fields) => THRESHOLD_KEYS.iter().find_map(|key| fields.get(*key))?,
        other => other,
    };

    u32::try_from(number.as_u64()?).ok()
}

fn list_files(files: &Value) -> Vec<String> {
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

fn find_script_values(text: &str, name: &str) -> Vec<(String, String)> {
    let quoted_ends = ["'", "\""].iter().flat_map(|quote| {
        let quoted = format!("{quote}{name}{quote}");

        text.match_indices(&quoted)
            .map(|(start, _)| start + quoted.len())
            .collect::<Vec<usize>>()
    });
    let bare_ends = text
        .match_indices(name)
        .filter(|(start, _)| is_bare_key_start(text, *start))
        .map(|(start, _)| start + name.len());

    quoted_ends
        .chain(bare_ends)
        .filter_map(|after_name| {
            let literal = read_script_value(text.get(after_name..)?)?;

            Some((name.to_owned(), literal))
        })
        .collect()
}

fn is_bare_key_start(text: &str, start: usize) -> bool {
    let previous = text[..start].chars().next_back();

    !previous.is_some_and(|character| {
        character.is_ascii_alphanumeric() || matches!(character, '_' | '-' | '/' | '\'' | '"' | '.')
    })
}

fn read_script_value(rest: &str) -> Option<String> {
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

#[cfg(test)]
mod tests {
    use super::*;

    const OXLINT: &str = r#"{
      // complexity limits
      "rules": {
        "sonarjs/cognitive-complexity": ["error", 15],
        "max-lines-per-function": ["error", { "max": 50, "skipBlankLines": true }],
        "eslint/max-depth": "warn",
        "no-console": "error",
      },
      "overrides": [
        { "files": ["**/*.tsx"], "rules": { "max-lines-per-function": ["error", { "max": 80 }] } },
        { "files": ["**/*.test.ts", "scripts/**"], "rules": { "sonarjs/cognitive-complexity": "off" } }
      ]
    }"#;

    fn describe(rules: &[ComplexityRule]) -> Vec<String> {
        rules
            .iter()
            .map(|rule| {
                format!(
                    "{} {:?} {:?} default={} {:?}",
                    rule.rule, rule.severity, rule.threshold, rule.default_threshold, rule.files
                )
            })
            .collect()
    }

    #[test]
    fn json_config_reads_thresholds_overrides_and_exemptions() {
        let rules = parse_lint_json(("oxlint", "frontend/.oxlintrc.json"), OXLINT);

        assert_eq!(
            describe(&rules),
            [
                "max-depth Warn Some(4) default=true []",
                "max-lines-per-function Error Some(50) default=false []",
                "sonarjs/cognitive-complexity Error Some(15) default=false []",
                "max-lines-per-function Error Some(80) default=false [\"**/*.tsx\"]",
                "sonarjs/cognitive-complexity Off None default=false [\"**/*.test.ts\", \"scripts/**\"]",
            ]
        );
    }

    #[test]
    fn a_rule_turned_off_for_the_whole_config_is_not_listed() {
        let rules = parse_lint_json(
            ("eslint", ".eslintrc.json"),
            r#"{"rules": {"complexity": "off"}}"#,
        );

        assert_eq!(rules, Vec::new());
    }

    #[test]
    fn script_config_reads_literal_rule_values_with_bare_or_quoted_names() {
        let text = "export default [{ rules: { complexity: ['error', { max: 12 }], 'max-depth': [2, 3], 'max-params': LIMIT } }];";
        let rules = parse_lint_script(("eslint", "eslint.config.js"), text);

        assert_eq!(
            describe(&rules),
            [
                "complexity Error Some(12) default=false []",
                "max-depth Error Some(3) default=false []",
            ]
        );
    }
}
