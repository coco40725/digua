use serde_json::Value;

pub fn read_saved_focus(report_directory: &std::path::Path) -> Value {
    let focus_text =
        std::fs::read_to_string(report_directory.join("focus.json")).unwrap_or_default();

    serde_json::from_str(&focus_text).unwrap_or(Value::Null)
}
