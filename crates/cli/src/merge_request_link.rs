use digua_core::ui_language::UiLanguage;

use crate::forge_remote::ForgeRemote;

const GITLAB_MARKER: &str = "/-/merge_requests/";
const GITHUB_MARKER: &str = "/pull/";
const LOCAL_REF_PREFIX: &str = "refs/digua/";
const REMOTE_REF_PREFIXES: [&str; 2] = ["refs/merge-requests/", "refs/pull/"];

/// 使用者貼上的 MR 連結：哪個 forge、哪個 repo、第幾號。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MergeRequestLink {
    pub remote: ForgeRemote,
    pub number: u64,
}

impl MergeRequestLink {
    pub fn parse(link: &str, language: UiLanguage) -> Result<Self, String> {
        let unreadable = || {
            language.select(
                format!(
                    "{link} is not a merge request link digua knows; it should look like https://gitlab.example.com/group/project/-/merge_requests/12 or https://github.com/owner/repo/pull/12"
                ),
                format!(
                    "{link} 不是認得的 MR 連結，要長得像 https://gitlab.example.com/group/project/-/merge_requests/12 或 https://github.com/owner/repo/pull/12"
                ),
            )
        };
        let address = strip_scheme_and_suffix(link.trim()).ok_or_else(unreadable)?;
        let (host, path) = address.split_once('/').ok_or_else(unreadable)?;

        parse_forge_path(host, path).ok_or_else(unreadable)
    }

    pub fn is_same_project(&self, origin: &ForgeRemote) -> bool {
        let (Some((link_host, link_path)), Some((origin_host, origin_path))) =
            (self.remote.location(), origin.location())
        else {
            return false;
        };
        let same_host = link_host.eq_ignore_ascii_case(origin_host) || !origin_host.contains('.');

        self.remote.key() == origin.key()
            && same_host
            && link_path.eq_ignore_ascii_case(origin_path)
    }

    pub fn remote_ref(&self) -> String {
        match self.remote {
            ForgeRemote::GitHub { .. } => format!("refs/pull/{}/head", self.number),
            _ => format!("refs/merge-requests/{}/head", self.number),
        }
    }

    pub fn label(&self) -> String {
        match self.remote {
            ForgeRemote::GitHub { .. } => format!("#{}", self.number),
            _ => format!("!{}", self.number),
        }
    }
}

pub fn compute_local_ref(remote_ref: &str) -> Option<String> {
    let relative_ref = REMOTE_REF_PREFIXES
        .iter()
        .find_map(|prefix| remote_ref.strip_prefix(prefix).map(|rest| (prefix, rest)))?;
    let (prefix, rest) = relative_ref;
    let is_plain = rest.split('/').all(|segment| {
        !segment.is_empty() && segment.chars().all(|letter| letter.is_ascii_alphanumeric())
    });

    is_plain.then(|| {
        format!(
            "{LOCAL_REF_PREFIX}{}{rest}",
            prefix.trim_start_matches("refs/")
        )
    })
}

fn strip_scheme_and_suffix(link: &str) -> Option<&str> {
    let (_, address) = link.split_once("://")?;
    let without_fragment = address.split(['?', '#']).next()?;

    Some(without_fragment.trim_end_matches('/'))
}

fn parse_forge_path(host: &str, path: &str) -> Option<MergeRequestLink> {
    let slashed_path = format!("/{path}");

    if let Some((project_path, rest)) = slashed_path.split_once(GITLAB_MARKER) {
        let remote = ForgeRemote::GitLab {
            host: host.to_owned(),
            project_path: project_path.trim_start_matches('/').to_owned(),
        };

        return create_link(remote, rest);
    }

    let (project_path, rest) = slashed_path.split_once(GITHUB_MARKER)?;
    let remote = ForgeRemote::GitHub {
        host: host.to_owned(),
        project_path: project_path.trim_start_matches('/').to_owned(),
    };

    create_link(remote, rest)
}

fn create_link(remote: ForgeRemote, rest: &str) -> Option<MergeRequestLink> {
    let number_text = rest.split('/').next()?;
    let number = number_text.parse().ok()?;
    let has_project = remote
        .location()
        .is_some_and(|(_, project_path)| !project_path.is_empty());

    has_project.then_some(MergeRequestLink { remote, number })
}

#[cfg(test)]
fn build_gitlab(host: &str, project_path: &str) -> ForgeRemote {
    ForgeRemote::GitLab {
        host: host.to_owned(),
        project_path: project_path.to_owned(),
    }
}

/// 功能：選要分析的 branch 或 MR
/// 規則：貼上 MR 連結就認得出是哪個專案的第幾號，認不出來就拒絕
#[cfg(test)]
mod pasted_link_tests {
    use super::*;

    /// GitLab 的連結，專案在好幾層群組底下，後面還帶著分頁和留言位置：認成 `!123`
    #[test]
    fn a_gitlab_link_keeps_nested_groups_and_ignores_tabs_and_anchors() {
        let link = MergeRequestLink::parse(
            "https://gitlab.example.com/shop/backend/api/-/merge_requests/123/diffs?commit_id=abc#note_1",
            UiLanguage::English,
        )
        .unwrap();

        assert_eq!(
            link.remote,
            build_gitlab("gitlab.example.com", "shop/backend/api")
        );
        assert_eq!(link.number, 123);
        assert_eq!(link.remote_ref(), "refs/merge-requests/123/head");
        assert_eq!(link.label(), "!123");
    }

    /// GitHub 的 PR 連結，停在檔案分頁：認成 `#7`
    #[test]
    fn a_github_link_is_a_pull_request() {
        let link = MergeRequestLink::parse(
            "https://github.com/coco/digua/pull/7/files",
            UiLanguage::English,
        )
        .unwrap();

        assert_eq!(link.remote.key(), "github");
        assert_eq!(link.remote_ref(), "refs/pull/7/head");
        assert_eq!(link.label(), "#7");
    }

    /// 少了編號、少了專案、貼成 issue、沒寫 `https://`：都拒絕
    #[test]
    fn links_without_a_number_or_a_project_are_refused() {
        for link in [
            "https://gitlab.example.com/shop/api/-/merge_requests/",
            "https://gitlab.example.com/-/merge_requests/3",
            "https://github.com/coco/digua/issues/7",
            "gitlab.example.com/shop/api/-/merge_requests/3",
        ] {
            assert!(
                MergeRequestLink::parse(link, UiLanguage::English).is_err(),
                "{link}"
            );
        }
    }
}

/// 功能：選要分析的 branch 或 MR
/// 規則：連結的主機和專案跟 repo 的 origin 相同，才算同一個專案
#[cfg(test)]
mod same_project_tests {
    use super::*;

    /// 大小寫不同、origin 用 SSH 別名都算相同；主機或專案不一樣就不算
    #[test]
    fn the_link_matches_an_origin_on_the_same_host_or_an_ssh_alias() {
        let link = MergeRequestLink::parse(
            "https://gitlab.example.com/Shop/API/-/merge_requests/3",
            UiLanguage::English,
        )
        .unwrap();

        assert!(link.is_same_project(&build_gitlab("gitlab.example.com", "shop/api")));
        assert!(link.is_same_project(&build_gitlab("gitlab-work", "shop/api")));
        assert!(!link.is_same_project(&build_gitlab("gitlab.other.com", "shop/api")));
        assert!(!link.is_same_project(&build_gitlab("gitlab.example.com", "shop/web")));
    }
}

/// 不是規則：計算細節
#[cfg(test)]
mod calculation_tests {
    use super::*;

    #[test]
    fn only_merge_request_refs_get_a_local_ref() {
        assert_eq!(
            compute_local_ref("refs/merge-requests/3/head").as_deref(),
            Some("refs/digua/merge-requests/3/head")
        );
        assert_eq!(
            compute_local_ref("refs/pull/7/head").as_deref(),
            Some("refs/digua/pull/7/head")
        );
        assert_eq!(compute_local_ref("refs/heads/main"), None);
        assert_eq!(compute_local_ref("refs/pull/../../heads/main"), None);
    }
}
