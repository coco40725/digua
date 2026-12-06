pub const REPORT_MARKER: &str = "<!-- digua-report -->";

const TRUNCATION_NOTE: &str = "\n\n……報告太長，後面省略。";

#[must_use]
pub fn compose_comment(summary: &str, artifact_url: Option<&str>, max_length: usize) -> String {
    let footer = artifact_url.map_or_else(String::new, |url| format!("\n\n完整報告：{url}"));
    let fixed_length = REPORT_MARKER.len() + 1 + footer.len();
    let body_budget = max_length.saturating_sub(fixed_length);
    let body = truncate_summary(summary, body_budget);

    format!("{REPORT_MARKER}\n{body}{footer}")
}

#[must_use]
pub fn find_marked_comment(comments: &[(String, String)]) -> Option<&str> {
    comments
        .iter()
        .find(|(_, body)| body.contains(REPORT_MARKER))
        .map(|(id, _)| id.as_str())
}

fn truncate_summary(summary: &str, budget: usize) -> String {
    if summary.len() <= budget {
        return summary.to_owned();
    }

    let content_budget = budget.saturating_sub(TRUNCATION_NOTE.len());
    let cut = summary
        .char_indices()
        .map(|(index, _)| index)
        .take_while(|index| *index <= content_budget)
        .last()
        .unwrap_or_default();

    format!("{}{TRUNCATION_NOTE}", &summary[..cut])
}
