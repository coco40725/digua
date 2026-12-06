use digua_core::comment::find_marked_comment;

use crate::forge::http::{load_comments, read_env, send_request};

pub fn publish_comment(comment: &str) -> Result<String, String> {
    let api_url =
        std::env::var("GITHUB_API_URL").unwrap_or_else(|_| "https://api.github.com".to_owned());
    let repository = read_env("GITHUB_REPOSITORY")?;
    let pull_request = find_pull_request_number()?;
    let token = read_env("GITHUB_TOKEN")?;
    let headers = vec![
        format!("Authorization: Bearer {token}"),
        "Accept: application/vnd.github+json".to_owned(),
        "Content-Type: application/json".to_owned(),
    ];
    let comments_url = format!("{api_url}/repos/{repository}/issues/{pull_request}/comments");
    let existing_comments = load_comments(&comments_url, &headers)?;
    let body = serde_json::json!({ "body": comment }).to_string();

    if let Some(comment_id) = find_marked_comment(&existing_comments) {
        let existing_comment_url =
            format!("{api_url}/repos/{repository}/issues/comments/{comment_id}");

        send_request("PATCH", &existing_comment_url, &headers, Some(&body))?;

        return Ok(format!("updated GitHub comment {comment_id}"));
    }

    send_request("POST", &comments_url, &headers, Some(&body))?;

    Ok("created a GitHub comment".to_owned())
}

fn find_pull_request_number() -> Result<String, String> {
    if let Ok(number) = std::env::var("DIGUA_PR_NUMBER") {
        return Ok(number);
    }

    let reference = read_env("GITHUB_REF")?;

    reference
        .strip_prefix("refs/pull/")
        .and_then(|rest| rest.split('/').next())
        .map(str::to_owned)
        .ok_or_else(|| format!("GITHUB_REF {reference} is not a pull request; set DIGUA_PR_NUMBER"))
}
