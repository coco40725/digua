use std::io;
use std::path::Path;
use std::process::{Command, Output};

const GITHUB_HOST: &str = "github.com";
const LISTED_MERGE_REQUESTS: &str = "50";
const GITHUB_FIELDS: &str = "number,title,headRefName,baseRefName,author";

/// origin 指向的 forge：GitHub、GitLab 或認不出來的主機，連同 repo 在上面的路徑。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ForgeRemote {
    GitHub { host: String, project_path: String },
    GitLab { host: String, project_path: String },
    Other,
}

impl ForgeRemote {
    pub fn parse(remote_url: &str) -> Self {
        let Some((host, project_path)) = split_remote_url(remote_url) else {
            return Self::Other;
        };
        let lowercase_host = host.to_ascii_lowercase();

        if lowercase_host.contains("github") {
            return Self::GitHub { host, project_path };
        }

        if lowercase_host.contains("gitlab") {
            return Self::GitLab { host, project_path };
        }

        Self::Other
    }

    pub fn location(&self) -> Option<(&str, &str)> {
        match self {
            Self::GitHub { host, project_path } | Self::GitLab { host, project_path } => {
                Some((host, project_path))
            }
            Self::Other => None,
        }
    }

    pub fn key(&self) -> &'static str {
        match self {
            Self::GitHub { .. } => "github",
            Self::GitLab { .. } => "gitlab",
            Self::Other => "other",
        }
    }

    pub fn list_command(&self) -> Option<(&'static str, Vec<String>)> {
        match self {
            Self::GitHub { host, project_path } => {
                Some(("gh", list_github_arguments(host, project_path)))
            }
            Self::GitLab { host, project_path } => {
                Some(("glab", list_gitlab_arguments(host, project_path)))
            }
            Self::Other => None,
        }
    }

    pub fn build_view_command(&self, number: u64) -> Option<(&'static str, Vec<String>)> {
        let number_text = number.to_string();

        match self {
            Self::GitHub { host, project_path } => {
                let mut arguments = ["pr", "view", &number_text, "--json", GITHUB_FIELDS]
                    .map(str::to_owned)
                    .to_vec();

                arguments.extend([
                    "--repo".to_owned(),
                    compute_github_repository(host, project_path),
                ]);

                Some(("gh", arguments))
            }
            Self::GitLab { host, project_path } => {
                let mut arguments = ["mr", "view", &number_text, "-F", "json"]
                    .map(str::to_owned)
                    .to_vec();

                arguments.extend(compute_gitlab_repository_arguments(host, project_path));

                Some(("glab", arguments))
            }
            Self::Other => None,
        }
    }

    pub fn source_url_template(&self) -> Option<String> {
        match self {
            Self::GitHub { host, project_path } => Some(format!(
                "https://{}/{project_path}/blob/{{revision}}/{{path}}#L{{line}}",
                find_github_web_host(host)
            )),
            Self::GitLab { host, project_path } if !is_alias_host(host) => Some(format!(
                "https://{host}/{project_path}/-/blob/{{revision}}/{{path}}#L{{line}}"
            )),
            Self::GitLab { .. } | Self::Other => None,
        }
    }
}

fn split_remote_url(remote_url: &str) -> Option<(String, String)> {
    let trimmed = remote_url.trim().trim_end_matches('/');
    let without_suffix = trimmed.strip_suffix(".git").unwrap_or(trimmed);
    let (authority, project_path) = match without_suffix.split_once("://") {
        Some((_, address)) => address.split_once('/')?,
        None => without_suffix.split_once(':')?,
    };
    let host_and_port = authority.rsplit('@').next().unwrap_or(authority);
    let host = host_and_port.split(':').next().unwrap_or(host_and_port);

    if host.is_empty() || project_path.is_empty() || project_path.starts_with('/') {
        return None;
    }

    Some((host.to_owned(), project_path.to_owned()))
}

fn find_github_web_host(host: &str) -> &str {
    if is_alias_host(host) {
        return GITHUB_HOST;
    }

    host
}

fn is_alias_host(host: &str) -> bool {
    !host.contains('.')
}

pub fn run_forge_tool(
    repository: &Path,
    program: &str,
    arguments: &[String],
) -> io::Result<Output> {
    Command::new(program)
        .args(arguments)
        .current_dir(repository)
        .env("GH_PROMPT_DISABLED", "1")
        .env("NO_PROMPT", "1")
        .output()
}

fn compute_github_repository(host: &str, project_path: &str) -> String {
    if is_alias_host(host) || host == GITHUB_HOST {
        return project_path.to_owned();
    }

    format!("{host}/{project_path}")
}

fn compute_gitlab_repository_arguments(host: &str, project_path: &str) -> Vec<String> {
    if is_alias_host(host) {
        return Vec::new();
    }

    vec![
        "--repo".to_owned(),
        format!("https://{host}/{project_path}"),
    ]
}

fn list_github_arguments(host: &str, project_path: &str) -> Vec<String> {
    let repository = compute_github_repository(host, project_path);

    [
        "pr",
        "list",
        "--state",
        "open",
        "--limit",
        LISTED_MERGE_REQUESTS,
        "--json",
        GITHUB_FIELDS,
        "--repo",
        &repository,
    ]
    .map(str::to_owned)
    .to_vec()
}

fn list_gitlab_arguments(host: &str, project_path: &str) -> Vec<String> {
    let mut arguments = [
        "mr",
        "list",
        "-F",
        "json",
        "--per-page",
        LISTED_MERGE_REQUESTS,
    ]
    .map(str::to_owned)
    .to_vec();

    arguments.extend(compute_gitlab_repository_arguments(host, project_path));

    arguments
}

/// 功能：選要分析的 branch 或 MR
/// 規則：從 origin 網址認出 GitHub 或 GitLab，去對的專案列 MR
#[cfg(test)]
mod forge_detection_tests {
    use super::*;

    /// `git@`、`ssh://`、`https://` 三種寫法都認成同一個 GitHub 專案
    #[test]
    fn scp_ssh_and_https_urls_name_the_same_github_project() {
        let expected = build_github("github.com", "coco/digua");

        assert_eq!(
            ForgeRemote::parse("git@github.com:coco/digua.git"),
            expected
        );
        assert_eq!(
            ForgeRemote::parse("ssh://git@github.com:22/coco/digua.git"),
            expected
        );
        assert_eq!(
            ForgeRemote::parse("https://github.com/coco/digua/"),
            expected
        );
    }

    /// SSH 別名 `github-personal` 也認得，原始碼連結指到 `github.com`
    #[test]
    fn ssh_alias_hosts_are_recognised_by_name() {
        let remote = ForgeRemote::parse("git@github-personal:coco/digua.git");

        assert_eq!(remote, build_github("github-personal", "coco/digua"));
        assert_eq!(
            remote.source_url_template().unwrap_or_default(),
            "https://github.com/coco/digua/blob/{revision}/{path}#L{line}"
        );
    }

    /// 自架 GitLab 的多層群組會完整帶給 `glab`
    #[test]
    fn gitlab_keeps_nested_groups_and_its_own_host() {
        let remote = ForgeRemote::parse("git@gitlab.example.com:shop/backend/api.git");
        let (program, arguments) = remote.list_command().unwrap_or_default();

        assert_eq!(remote.key(), "gitlab");
        assert_eq!(program, "glab");
        assert!(arguments.ends_with(&[
            "--repo".to_owned(),
            "https://gitlab.example.com/shop/backend/api".to_owned()
        ]));
    }

    /// 自架 GitHub 的主機名稱會帶給 `gh`
    #[test]
    fn github_enterprise_hosts_are_passed_to_gh() {
        let remote = build_github("github.example.com", "coco/digua");
        let (_, arguments) = remote.list_command().unwrap_or_default();

        assert_eq!(
            arguments.last().map(String::as_str),
            Some("github.example.com/coco/digua")
        );
    }

    /// origin 是本機路徑或不認得的主機時，不列 MR
    #[test]
    fn local_paths_and_unknown_hosts_have_no_forge() {
        assert_eq!(ForgeRemote::parse("/srv/git/digua.git"), ForgeRemote::Other);
        assert_eq!(
            ForgeRemote::parse("git@git.example.com:coco/digua.git"),
            ForgeRemote::Other
        );
        assert_eq!(ForgeRemote::Other.list_command(), None);
    }

    /// 查單一 MR 時帶上編號和專案
    #[test]
    fn viewing_one_merge_request_names_its_number_and_project() {
        let gitlab = ForgeRemote::parse("git@gitlab.example.com:shop/api.git");
        let (program, arguments) = gitlab.build_view_command(7).unwrap_or_default();

        assert_eq!(program, "glab");
        assert_eq!(
            arguments,
            [
                "mr",
                "view",
                "7",
                "-F",
                "json",
                "--repo",
                "https://gitlab.example.com/shop/api"
            ]
        );

        let (_, github_arguments) = build_github("github-personal", "coco/digua")
            .build_view_command(12)
            .unwrap_or_default();

        assert_eq!(&github_arguments[..3], ["pr", "view", "12"]);
        assert_eq!(
            github_arguments.last().map(String::as_str),
            Some("coco/digua")
        );
    }

    fn build_github(host: &str, project_path: &str) -> ForgeRemote {
        ForgeRemote::GitHub {
            host: host.to_owned(),
            project_path: project_path.to_owned(),
        }
    }
}
