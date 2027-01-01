use serde_json::Value;

use crate::lint_config_text::{list_files, parse_script_value, read_script_value};

const FILES_KEY: &str = "files";
const SOURCE_FOLDERS: [&str; 2] = ["**", "src"];

/// JS 設定裡，`position` 這條規則所在的那一塊只套用在哪些檔案；整份都套用時是空的。
/// `files` 用變數寫、讀不出內容時，照原文列出來。
pub fn find_script_files(text: &str, position: usize) -> Vec<String> {
    let code = list_code_characters(text);
    let open_braces = list_open_braces(&code, position);
    let Some(block_start) = open_braces.iter().rev().nth(1) else {
        return Vec::new();
    };
    let Some(literal) = find_files_literal(text, &code, *block_start) else {
        return Vec::new();
    };
    let patterns = list_files(&parse_script_value(&literal).unwrap_or(Value::Null));

    if patterns.iter().any(|pattern| is_every_source(pattern)) {
        return Vec::new();
    }

    if patterns.is_empty() {
        vec![literal]
    } else {
        patterns
    }
}

fn find_files_literal(text: &str, code: &[(usize, char)], block_start: usize) -> Option<String> {
    let mut depth = 0_usize;

    for (index, character) in code.iter().filter(|(index, _)| *index >= block_start) {
        depth = match character {
            '{' => depth + 1,
            '}' => depth.checked_sub(1).filter(|remaining| *remaining > 0)?,
            _ => depth,
        };

        if depth == 1
            && let Some(literal) = read_files_value(text, *index)
        {
            return Some(literal);
        }
    }

    None
}

fn read_files_value(text: &str, index: usize) -> Option<String> {
    let is_key_start = !text[..index]
        .chars()
        .next_back()
        .is_some_and(|previous| previous.is_ascii_alphanumeric() || previous == '_');
    let rest = text[index..].trim_start_matches(['\'', '"']);
    let after_key = rest.strip_prefix(FILES_KEY).filter(|_| is_key_start)?;

    read_script_value(after_key.trim_start_matches(['\'', '"']))
}

fn list_open_braces(code: &[(usize, char)], position: usize) -> Vec<usize> {
    let mut open_braces: Vec<usize> = Vec::new();

    for (index, character) in code.iter().take_while(|(index, _)| *index < position) {
        match character {
            '{' => open_braces.push(*index),
            '}' => {
                open_braces.pop();
            }
            _ => {}
        }
    }

    open_braces
}

/// 去掉註解和字串內容之後剩下的字元；字串只留開頭那個引號，才認得出加了引號的 key。
fn list_code_characters(text: &str) -> Vec<(usize, char)> {
    let mut code: Vec<(usize, char)> = Vec::new();
    let mut skipped_until = 0;

    for (index, character) in text.char_indices() {
        if index < skipped_until {
            continue;
        }

        match find_skip_length(&text[index..], character) {
            Some(length) => skipped_until = index + length,
            None => skipped_until = index,
        }

        if character != '/' || skipped_until == index {
            code.push((index, character));
        }
    }

    code
}

fn find_skip_length(rest: &str, first: char) -> Option<usize> {
    match first {
        '\'' | '"' | '`' => Some(count_string_length(rest, first)),
        '/' if rest.starts_with("//") => Some(rest.find('\n').unwrap_or(rest.len())),
        '/' if rest.starts_with("/*") => Some(rest.find("*/").map_or(rest.len(), |end| end + 2)),
        _ => None,
    }
}

fn count_string_length(rest: &str, quote: char) -> usize {
    let mut is_escaped = false;

    for (index, character) in rest.char_indices().skip(1) {
        if character == quote && !is_escaped {
            return index + character.len_utf8();
        }

        is_escaped = character == '\\' && !is_escaped;
    }

    rest.len()
}

/// `**/*.ts`、`src/**/*.{ts,tsx}` 這種只看副檔名的寫法涵蓋所有程式，等於整份都套用。
fn is_every_source(pattern: &str) -> bool {
    let (folders, file_name) = pattern.rsplit_once('/').unwrap_or(("**", pattern));
    let is_any_name = file_name
        .strip_prefix("*.")
        .is_some_and(|extension| !extension.contains('.'));

    is_any_name
        && folders
            .split('/')
            .all(|folder| SOURCE_FOLDERS.contains(&folder))
}

/// 功能：程式碼規則
/// 規則：JS 寫的設定寫了 `files` 時，規則只算在那些檔案上
#[cfg(test)]
mod script_files_tests {
    use super::*;

    const CONFIG: &str = "export default [
  // { files: ['commented/**'],
  { ignores: ['{dist'] },
  { 'files': ['**/*.test.ts', 'e2e/**'], rules: { 'max-depth': 'off' } },
  { files: TEST_FILES, rules: { complexity: 'off' } },
  { languageOptions: { files: ['inner/**'] }, rules: { 'max-params': 'error' } },
  { files: ['src/**/*.{ts,tsx}'], rules: { 'max-lines': 'error' } },
];";

    /// 測試檔那一塊關掉巢狀深度：列出 `**/*.test.ts` 和 `e2e/**` 兩個範圍
    #[test]
    fn rule_in_a_scoped_block_lists_its_files() {
        assert_eq!(find_files("max-depth"), ["**/*.test.ts", "e2e/**"]);
    }

    /// `files` 用變數 `TEST_FILES` 寫：範圍列出變數名稱，不會當成整個專案
    #[test]
    fn files_held_in_a_variable_are_listed_by_name() {
        assert_eq!(find_files("complexity"), ["TEST_FILES"]);
    }

    /// 那一塊自己沒寫 `files`，或寫的是所有 `.ts`、`.tsx`：算整個專案都套用
    #[test]
    fn block_covering_every_source_file_has_no_scope() {
        assert_eq!(find_files("max-params"), [] as [String; 0]);
        assert_eq!(find_files("max-lines"), [] as [String; 0]);
    }

    fn find_files(rule: &str) -> Vec<String> {
        find_script_files(CONFIG, CONFIG.find(rule).unwrap())
    }
}
