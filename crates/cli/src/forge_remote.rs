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

fn list_github_arguments(host: &str, project_path: &str) -> Vec<String> {
    let repository = if is_alias_host(host) || host == GITHUB_HOST {
        project_path.to_owned()
    } else {
        format!("{host}/{project_path}")
    };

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

    if !is_alias_host(host) {
        arguments.extend([
            "--repo".to_owned(),
            format!("https://{host}/{project_path}"),
        ]);
    }

    arguments
}

#[cfg(test)]
mod tests {
    use super::*;

    fn build_github(host: &str, project_path: &str) -> ForgeRemote {
        ForgeRemote::GitHub {
            host: host.to_owned(),
            project_path: project_path.to_owned(),
        }
    }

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

    #[test]
    fn ssh_alias_hosts_are_recognised_by_name() {
        let remote = ForgeRemote::parse("git@github-personal:coco/digua.git");

        assert_eq!(remote, build_github("github-personal", "coco/digua"));
        assert_eq!(
            remote.source_url_template().unwrap_or_default(),
            "https://github.com/coco/digua/blob/{revision}/{path}#L{line}"
        );
    }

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

    #[test]
    fn local_paths_and_unknown_hosts_have_no_forge() {
        assert_eq!(ForgeRemote::parse("/srv/git/digua.git"), ForgeRemote::Other);
        assert_eq!(
            ForgeRemote::parse("git@git.example.com:coco/digua.git"),
            ForgeRemote::Other
        );
        assert_eq!(ForgeRemote::Other.list_command(), None);
    }

    #[test]
    fn github_enterprise_hosts_are_passed_to_gh() {
        let remote = build_github("github.example.com", "coco/digua");
        let (_, arguments) = remote.list_command().unwrap_or_default();

        assert_eq!(
            arguments.last().map(String::as_str),
            Some("github.example.com/coco/digua")
        );
    }
}
