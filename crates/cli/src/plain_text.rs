use digua_core::ui_language::UiLanguage;
use serde_json::Value;

const INDENT: &str = "  ";

#[must_use]
pub fn render_answer(answer: &Value, format: &str, language: UiLanguage) -> String {
    match format {
        "text" => render_plain_text(answer, language),
        _ => answer.to_string(),
    }
}

fn render_plain_text(answer: &Value, language: UiLanguage) -> String {
    let mut lines: Vec<String> = Vec::new();

    push_value(&mut lines, answer, 0, language);

    lines.join("\n")
}

fn push_value(lines: &mut Vec<String>, answer: &Value, depth: usize, language: UiLanguage) {
    match answer {
        Value::Object(fields) => {
            for (key, field) in fields {
                push_field(lines, (key, field), depth, language);
            }
        }
        Value::Array(entries) => {
            for entry in entries {
                push_entry(lines, entry, depth, language);
            }
        }
        scalar => lines.push(format!(
            "{}{}",
            INDENT.repeat(depth),
            render_scalar(scalar, depth, language)
        )),
    }
}

fn push_field(
    lines: &mut Vec<String>,
    (key, field): (&str, &Value),
    depth: usize,
    language: UiLanguage,
) {
    let prefix = INDENT.repeat(depth);

    if is_nested(field) {
        lines.push(format!("{prefix}{key}:"));
        push_value(lines, field, depth + 1, language);

        return;
    }

    lines.push(format!(
        "{prefix}{key}: {}",
        render_scalar(field, depth + 1, language)
    ));
}

fn push_entry(lines: &mut Vec<String>, entry: &Value, depth: usize, language: UiLanguage) {
    let prefix = INDENT.repeat(depth);

    if !is_nested(entry) {
        lines.push(format!(
            "{prefix}- {}",
            render_scalar(entry, depth + 1, language)
        ));

        return;
    }

    lines.push(format!("{prefix}-"));
    push_value(lines, entry, depth + 1, language);
}

fn is_nested(answer: &Value) -> bool {
    match answer {
        Value::Object(fields) => !fields.is_empty(),
        Value::Array(entries) => !entries.is_empty(),
        _ => false,
    }
}

fn render_scalar(answer: &Value, continuation_depth: usize, language: UiLanguage) -> String {
    match answer {
        Value::String(text) => {
            text.replace('\n', &format!("\n{}", INDENT.repeat(continuation_depth)))
        }
        Value::Null | Value::Array(_) | Value::Object(_) => {
            language.select("(none)", "（無）").to_owned()
        }
        other => other.to_string(),
    }
}

/// 功能：用指令查報告
/// 規則：文字格式的答案，多行內容會縮排，空欄位照終端機語言寫「（無）」
#[cfg(test)]
mod text_layout_tests {
    use digua_core::ui_language::UiLanguage;
    use serde_json::json;

    use super::render_plain_text;

    /// 兩行的說明，第二行縮排在同一個欄位底下
    #[test]
    fn multi_line_text_stays_under_its_field() {
        let answer = json!([{ "text": "第一行\n第二行" }]);

        assert_eq!(
            render_plain_text(&answer, UiLanguage::Chinese),
            "-\n  text: 第一行\n    第二行"
        );
    }

    /// 空欄位中文寫「（無）」，英文寫 `(none)`
    #[test]
    fn an_empty_field_is_named_in_the_terminal_language() {
        let answer = json!({ "mode": null });

        assert_eq!(
            render_plain_text(&answer, UiLanguage::English),
            "mode: (none)"
        );
        assert_eq!(
            render_plain_text(&answer, UiLanguage::Chinese),
            "mode: （無）"
        );
    }
}
