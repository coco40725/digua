use std::io::ErrorKind;
use std::path::Path;
use std::process::Output;

use serde::Serialize;

use crate::forge_remote::{ForgeRemote, run_forge_tool};
use crate::git;
use crate::merge_request::MergeRequest;

const MAX_BRANCHES: usize = 300;
const MAX_MESSAGE_LINES: usize = 3;
const FALLBACK_BASES: [&str; 4] = ["origin/main", "origin/master", "main", "master"];

/// 起始頁第二步要列的東西：forge 上開著的 MR、repo 的 branch、預設的 base。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ChangeListing {
    pub forge: &'static str,
    pub forge_tool: Option<&'static str>,
    pub forge_status: &'static str,
    pub forge_message: Option<String>,
    pub merge_requests: Vec<MergeRequest>,
    pub branches: Vec<String>,
    pub default_base: Option<String>,
}

struct ForgeListing {
    status: &'static str,
    message: Option<String>,
    merge_requests: Vec<MergeRequest>,
}

impl ChangeListing {
    pub fn load(repository: &Path) -> Result<Self, String> {
        let origin_url = git::find_origin_url(repository)?;
        let forge = origin_url
            .as_deref()
            .map_or(ForgeRemote::Other, ForgeRemote::parse);
        let branch_refs = git::load_branch_refs(repository)?;
        let branches = parse_branch_names(&branch_refs);
        let origin_head = git::find_origin_head(repository)?;
        let default_base = find_default_base(origin_head, &branches);
        let forge_listing = load_merge_requests(repository, &forge);

        Ok(Self {
            forge: forge.key(),
            forge_tool: forge.list_command().map(|(program, _)| program),
            forge_status: forge_listing.status,
            forge_message: forge_listing.message,
            merge_requests: forge_listing.merge_requests,
            branches,
            default_base,
        })
    }
}

impl ForgeListing {
    fn new(status: &'static str, message: Option<String>) -> Self {
        Self {
            status,
            message,
            merge_requests: Vec::new(),
        }
    }
}

fn load_merge_requests(repository: &Path, forge: &ForgeRemote) -> ForgeListing {
    let Some((program, arguments)) = forge.list_command() else {
        return ForgeListing::new("unsupported", None);
    };
    let output = run_forge_tool(repository, program, &arguments);

    match output {
        Err(error) if error.kind() == ErrorKind::NotFound => ForgeListing::new("missing", None),
        Err(error) => ForgeListing::new("failed", Some(error.to_string())),
        Ok(finished) => read_forge_output(forge, &finished),
    }
}

fn read_forge_output(forge: &ForgeRemote, finished: &Output) -> ForgeListing {
    if !finished.status.success() {
        let stderr_text = String::from_utf8_lossy(&finished.stderr);

        return ForgeListing::new("failed", Some(shorten_message(&stderr_text)));
    }

    let list_json = String::from_utf8_lossy(&finished.stdout);
    let parsed = match forge {
        ForgeRemote::GitLab { .. } => MergeRequest::parse_gitlab_list(&list_json),
        ForgeRemote::GitHub { .. } | ForgeRemote::Other => {
            MergeRequest::parse_github_list(&list_json)
        }
    };

    match parsed {
        Ok(merge_requests) => ForgeListing {
            status: "listed",
            message: None,
            merge_requests,
        },
        Err(message) => ForgeListing::new("failed", Some(message)),
    }
}

fn shorten_message(stderr_text: &str) -> String {
    stderr_text
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .take(MAX_MESSAGE_LINES)
        .collect::<Vec<&str>>()
        .join("\n")
}

fn parse_branch_names(branch_refs: &str) -> Vec<String> {
    branch_refs
        .lines()
        .map(str::trim)
        .filter_map(|reference| {
            if let Some(remote_branch) = reference.strip_prefix("refs/remotes/") {
                return (remote_branch != "origin/HEAD").then(|| remote_branch.to_owned());
            }

            reference.strip_prefix("refs/heads/").map(str::to_owned)
        })
        .take(MAX_BRANCHES)
        .collect()
}

fn find_default_base(origin_head: Option<String>, branches: &[String]) -> Option<String> {
    origin_head.or_else(|| {
        FALLBACK_BASES
            .iter()
            .find(|candidate| branches.iter().any(|branch| branch == *candidate))
            .map(|candidate| (*candidate).to_owned())
    })
}

/// 功能：選要分析的 branch 或 MR
/// 規則：起始頁列出 repo 的 branch，並先挑好要跟哪個 branch 比
#[cfg(test)]
mod branch_choices_tests {
    use super::*;

    /// 遠端 branch 顯示成 `origin/feature/x`，`origin/HEAD` 不列
    #[test]
    fn remote_branches_keep_the_origin_prefix_and_origin_head_is_dropped() {
        let branch_refs =
            "refs/remotes/origin/HEAD\nrefs/remotes/origin/feature/x\nrefs/heads/main\n";

        assert_eq!(
            parse_branch_names(branch_refs),
            ["origin/feature/x", "main"]
        );
    }

    /// origin 有預設 branch 就用它，沒有就用 `main`，都沒有就不預選
    #[test]
    fn the_default_base_is_origin_head_then_a_main_branch() {
        let branches = ["feature".to_owned(), "master".to_owned(), "main".to_owned()];

        assert_eq!(
            find_default_base(Some("origin/develop".to_owned()), &branches).as_deref(),
            Some("origin/develop")
        );
        assert_eq!(find_default_base(None, &branches).as_deref(), Some("main"));
        assert_eq!(find_default_base(None, &["feature".to_owned()]), None);
    }
}

/// 功能：選要分析的 branch 或 MR
/// 規則：列 MR 失敗時，顯示工具錯誤訊息的前三行
#[cfg(test)]
mod listing_errors_tests {
    use super::*;

    /// `gh` 要求登入的長訊息，只留前三行有字的內容
    #[test]
    fn long_errors_keep_their_first_lines() {
        assert_eq!(
            shorten_message(
                "\n  To get started with GitHub CLI, please run:  gh auth login\n\nmore\nand more\nlast\n"
            ),
            "To get started with GitHub CLI, please run:  gh auth login\nmore\nand more"
        );
    }
}

/// 功能：選要分析的 branch 或 MR
/// 規則：branch 最多列 300 個，MR 最多列 50 個
#[cfg(test)]
mod listing_limits_tests {
    use super::*;

    /// 301 個 branch 只列前 300 個
    #[test]
    fn branches_after_the_first_three_hundred_are_dropped() {
        let branch_refs: Vec<String> = (1..=301)
            .map(|index| format!("refs/heads/feature/{index}"))
            .collect();
        let branches = parse_branch_names(&branch_refs.join("\n"));

        assert_eq!(branches.len(), 300);
        assert_eq!(branches.last().map(String::as_str), Some("feature/300"));
    }

    /// 跟 `gh` 和 `glab` 都只要 50 個 MR
    #[test]
    fn both_tools_are_asked_for_fifty_merge_requests() {
        for (origin_url, limit_flag) in [
            ("git@github.com:coco/digua.git", "--limit"),
            ("git@gitlab.example.com:shop/api.git", "--per-page"),
        ] {
            let (_, arguments) = ForgeRemote::parse(origin_url).list_command().unwrap();
            let asks_for_fifty = arguments.windows(2).any(|pair| pair == [limit_flag, "50"]);

            assert!(asks_for_fifty, "{arguments:?}");
        }
    }
}
