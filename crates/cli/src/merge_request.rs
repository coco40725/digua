use serde::{Deserialize, Serialize};

/// forge 上一個開著的 MR（GitHub 叫 PR）：編號、標題、兩端的 branch 與作者。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MergeRequest {
    pub number: u64,
    pub title: String,
    pub head: String,
    pub base: String,
    pub author: String,
}

#[derive(Deserialize)]
struct GitHubPullRequest {
    number: u64,
    title: String,
    #[serde(rename = "headRefName")]
    head_ref_name: String,
    #[serde(rename = "baseRefName")]
    base_ref_name: String,
    author: Option<GitHubAuthor>,
}

#[derive(Deserialize)]
struct GitHubAuthor {
    login: String,
}

#[derive(Deserialize)]
struct GitLabMergeRequest {
    iid: u64,
    title: String,
    source_branch: String,
    target_branch: String,
    author: Option<GitLabAuthor>,
}

#[derive(Deserialize)]
struct GitLabAuthor {
    username: String,
}

impl MergeRequest {
    pub fn parse_github_list(list_json: &str) -> Result<Vec<Self>, String> {
        let pull_requests: Vec<GitHubPullRequest> = serde_json::from_str(list_json)
            .map_err(|error| format!("gh returned a list digua cannot read: {error}"))?;

        Ok(pull_requests.into_iter().map(Self::from).collect())
    }

    pub fn parse_gitlab_list(list_json: &str) -> Result<Vec<Self>, String> {
        let merge_requests: Vec<GitLabMergeRequest> = serde_json::from_str(list_json)
            .map_err(|error| format!("glab returned a list digua cannot read: {error}"))?;

        Ok(merge_requests.into_iter().map(Self::from).collect())
    }

    pub fn parse_github_view(view_json: &str) -> Result<Self, String> {
        serde_json::from_str::<GitHubPullRequest>(view_json)
            .map(Self::from)
            .map_err(|error| format!("gh returned a pull request digua cannot read: {error}"))
    }

    pub fn parse_gitlab_view(view_json: &str) -> Result<Self, String> {
        serde_json::from_str::<GitLabMergeRequest>(view_json)
            .map(Self::from)
            .map_err(|error| format!("glab returned a merge request digua cannot read: {error}"))
    }
}

impl From<GitHubPullRequest> for MergeRequest {
    fn from(pull_request: GitHubPullRequest) -> Self {
        Self {
            number: pull_request.number,
            title: pull_request.title,
            head: pull_request.head_ref_name,
            base: pull_request.base_ref_name,
            author: pull_request
                .author
                .map_or_else(String::new, |author| author.login),
        }
    }
}

impl From<GitLabMergeRequest> for MergeRequest {
    fn from(merge_request: GitLabMergeRequest) -> Self {
        Self {
            number: merge_request.iid,
            title: merge_request.title,
            head: merge_request.source_branch,
            base: merge_request.target_branch,
            author: merge_request
                .author
                .map_or_else(String::new, |author| author.username),
        }
    }
}

/// 功能：選要分析的 branch 或 MR
/// 規則：MR 清單列出編號、標題、兩端 branch 和作者；回應讀不懂就報錯
#[cfg(test)]
mod listing_fields_tests {
    use super::*;

    /// GitHub 的 12 號 PR，從 `feature/login` 併到 `main`，作者是 coco
    #[test]
    fn gh_pull_requests_map_head_and_base_ref_names() {
        let list_json = r#"[{"number":12,"title":"Add login","headRefName":"feature/login","baseRefName":"main","author":{"id":"U_1","is_bot":false,"login":"coco","name":"Coco"}}]"#;

        assert_eq!(
            MergeRequest::parse_github_list(list_json).unwrap(),
            [build_expected(12, "coco")]
        );
    }

    /// GitLab 的 MR 顯示專案內的 7 號，不是全站編號 90210
    #[test]
    fn glab_merge_requests_use_the_project_iid_not_the_global_id() {
        let list_json = r#"[{"id":90210,"iid":7,"title":"Add login","source_branch":"feature/login","target_branch":"main","state":"opened","author":{"id":3,"username":"coco","name":"Coco"},"web_url":"https://gitlab.example.com/shop/-/merge_requests/7"}]"#;

        assert_eq!(
            MergeRequest::parse_gitlab_list(list_json).unwrap(),
            [build_expected(7, "coco")]
        );
    }

    /// 沒有作者資料時留白
    #[test]
    fn a_missing_author_is_left_blank() {
        let list_json = r#"[{"number":12,"title":"Add login","headRefName":"feature/login","baseRefName":"main","author":null}]"#;

        assert_eq!(
            MergeRequest::parse_github_list(list_json).unwrap(),
            [build_expected(12, "")]
        );
    }

    /// 回應是一句文字或 401 錯誤時會報錯，不會當成沒有 MR
    #[test]
    fn output_that_is_not_a_list_is_an_error() {
        assert!(MergeRequest::parse_github_list("no pull requests match your search").is_err());
        assert!(MergeRequest::parse_gitlab_list(r#"{"message":"401 Unauthorized"}"#).is_err());
    }

    /// 查單一 MR 讀得到目標 branch `main`；格式不對就報錯
    #[test]
    fn a_single_merge_request_view_reads_the_target_branch() {
        let view_json = r#"{"iid":7,"title":"Add login","source_branch":"feature/login","target_branch":"main","state":"merged","author":{"username":"coco"}}"#;

        assert_eq!(
            MergeRequest::parse_gitlab_view(view_json).unwrap(),
            build_expected(7, "coco")
        );
        assert!(MergeRequest::parse_github_view("[]").is_err());
    }

    fn build_expected(number: u64, author: &str) -> MergeRequest {
        MergeRequest {
            number,
            title: "Add login".to_owned(),
            head: "feature/login".to_owned(),
            base: "main".to_owned(),
            author: author.to_owned(),
        }
    }
}
