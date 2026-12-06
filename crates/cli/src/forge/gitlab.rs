use digua_core::comment::find_marked_comment;

use crate::forge::http::{load_comments, read_env, send_request};

pub fn publish_comment(comment: &str) -> Result<String, String> {
    let api_url = read_env("CI_API_V4_URL")?;
    let project = read_env("CI_PROJECT_ID")?;
    let merge_request = read_env("CI_MERGE_REQUEST_IID")?;
    let token = read_env("DIGUA_GITLAB_TOKEN")?;
    let notes_url = format!("{api_url}/projects/{project}/merge_requests/{merge_request}/notes");
    let headers = vec![
        format!("PRIVATE-TOKEN: {token}"),
        "Content-Type: application/json".to_owned(),
    ];
    let existing_notes = load_comments(&notes_url, &headers)?;
    let body = serde_json::json!({ "body": comment }).to_string();

    if let Some(note_id) = find_marked_comment(&existing_notes) {
        send_request(
            "PUT",
            &format!("{notes_url}/{note_id}"),
            &headers,
            Some(&body),
        )?;

        return Ok(format!("updated GitLab note {note_id}"));
    }

    send_request("POST", &notes_url, &headers, Some(&body))?;

    Ok("created a GitLab note".to_owned())
}
