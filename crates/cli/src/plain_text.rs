use serde_json::Value;

const INDENT: &str = "  ";

#[must_use]
pub fn render_answer(answer: &Value, format: &str) -> String {
    match format {
        "text" => render_plain_text(answer),
        _ => answer.to_string(),
    }
}

fn render_plain_text(answer: &Value) -> String {
    let mut lines: Vec<String> = Vec::new();

    push_value(&mut lines, answer, 0);

    lines.join("\n")
}

fn push_value(lines: &mut Vec<String>, answer: &Value, depth: usize) {
    match answer {
        Value::Object(fields) => {
            for (key, field) in fields {
                push_field(lines, key, field, depth);
            }
        }
        Value::Array(entries) => {
            for entry in entries {
                push_entry(lines, entry, depth);
            }
        }
        scalar => lines.push(format!("{}{}", INDENT.repeat(depth), render_scalar(scalar))),
    }
}

fn push_field(lines: &mut Vec<String>, key: &str, field: &Value, depth: usize) {
    let prefix = INDENT.repeat(depth);

    if is_nested(field) {
        lines.push(format!("{prefix}{key}:"));
        push_value(lines, field, depth + 1);

        return;
    }

    lines.push(format!("{prefix}{key}: {}", render_scalar(field)));
}

fn push_entry(lines: &mut Vec<String>, entry: &Value, depth: usize) {
    let prefix = INDENT.repeat(depth);

    if !is_nested(entry) {
        lines.push(format!("{prefix}- {}", render_scalar(entry)));

        return;
    }

    lines.push(format!("{prefix}-"));
    push_value(lines, entry, depth + 1);
}

fn is_nested(answer: &Value) -> bool {
    match answer {
        Value::Object(fields) => !fields.is_empty(),
        Value::Array(entries) => !entries.is_empty(),
        _ => false,
    }
}

fn render_scalar(answer: &Value) -> String {
    match answer {
        Value::String(text) => text.clone(),
        Value::Null | Value::Array(_) | Value::Object(_) => "（無）".to_owned(),
        other => other.to_string(),
    }
}
