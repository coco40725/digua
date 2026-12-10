use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use digua_core::ui_language::UiLanguage;
use serde::Serialize;

use crate::forge_remote::{ForgeRemote, run_forge_tool};
use crate::git;
use crate::merge_request::MergeRequest;
use crate::merge_request_link::{MergeRequestLink, compute_local_ref};

const REMOTE_PREFIX: &str = "origin/";
const MAX_NOTE_CHARACTERS: usize = 300;
const NOTE_EN: &str = " Using the repository's default branch as the base for now.";
const NOTE_ZH: &str = "先用 repo 的預設 branch 當 base。";

/// 貼上的 MR 連結對到的東西：哪個記住的專案、標題、目標 branch、要從 origin 抓的 ref。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MergeRequestLookup {
    repository: PathBuf,
    name: String,
    number: u64,
    title: String,
    base: Option<String>,
    base_note: Option<String>,
    remote_ref: String,
    head: String,
}

impl MergeRequestLookup {
    pub fn load(
        link_text: &str,
        known_projects: &[PathBuf],
        language: UiLanguage,
    ) -> Result<Self, String> {
        let link = MergeRequestLink::parse(link_text, language)?;
        let repository = find_project(&link, known_projects, language)?;
        let remote_ref = link.remote_ref();
        let head = compute_local_ref(&remote_ref).ok_or_else(|| {
            language.select(
                format!("{remote_ref} is not a merge request ref"),
                format!("{remote_ref} 不是 MR 的 ref"),
            )
        })?;
        let forge_details = load_forge_details(&repository, &link, language);
        let name = repository
            .file_name()
            .map_or_else(String::new, |file_name| {
                file_name.to_string_lossy().into_owned()
            });

        Ok(Self {
            name,
            number: link.number,
            title: compose_title(&link, forge_details.as_ref().ok()),
            base: forge_details
                .as_ref()
                .ok()
                .map(|merge_request| format!("{REMOTE_PREFIX}{}", merge_request.base)),
            base_note: forge_details.err(),
            remote_ref,
            head,
            repository,
        })
    }
}

fn find_project(
    link: &MergeRequestLink,
    known_projects: &[PathBuf],
    language: UiLanguage,
) -> Result<PathBuf, String> {
    let matching_project = known_projects
        .iter()
        .find(|project| is_link_project(link, project));

    matching_project.cloned().ok_or_else(|| {
        let (host, project_path) = link.remote.location().unwrap_or_default();

        language.select(
            format!(
                "{host}/{project_path} is not one of your recent projects. Add the repository with \"Add a project from a folder\" on the left, then paste the link again"
            ),
            format!(
                "最近用過的專案裡沒有 {host}/{project_path}，先用左邊的「從資料夾加入專案」把這個 repo 加進來，再貼一次連結"
            ),
        )
    })
}

fn is_link_project(link: &MergeRequestLink, project: &Path) -> bool {
    let origin_url = git::find_origin_url(project).ok().flatten();

    origin_url.is_some_and(|url| link.is_same_project(&ForgeRemote::parse(&url)))
}

fn load_forge_details(
    repository: &Path,
    link: &MergeRequestLink,
    language: UiLanguage,
) -> Result<MergeRequest, String> {
    let (program, arguments) = link.remote.build_view_command(link.number).ok_or_else(|| {
        language.select(
            format!("digua does not recognize this forge.{NOTE_EN}"),
            format!("認不出這個 forge，{NOTE_ZH}"),
        )
    })?;
    let output = run_forge_tool(repository, program, &arguments).map_err(|error| {
        if error.kind() == ErrorKind::NotFound {
            return language.select(
                format!("{program} is not installed here, so the MR title and target branch are unknown.{NOTE_EN}"),
                format!("這台電腦沒有裝 {program}，查不到 MR 的標題和目標 branch，{NOTE_ZH}"),
            );
        }

        language.select(
            format!("{program} could not start: {error}.{NOTE_EN}"),
            format!("{program} 跑不起來：{error}。{NOTE_ZH}"),
        )
    })?;

    if !output.status.success() {
        let stderr_text = String::from_utf8_lossy(&output.stderr);
        let short_message: String = stderr_text
            .trim()
            .chars()
            .take(MAX_NOTE_CHARACTERS)
            .collect();

        return Err(language.select(
            format!("{program} could not find this MR: {short_message}.{NOTE_EN}"),
            format!("{program} 查不到這個 MR：{short_message}。{NOTE_ZH}"),
        ));
    }

    let view_json = String::from_utf8_lossy(&output.stdout);

    match link.remote {
        ForgeRemote::GitHub { .. } => MergeRequest::parse_github_view(&view_json),
        _ => MergeRequest::parse_gitlab_view(&view_json),
    }
}

fn compose_title(link: &MergeRequestLink, merge_request: Option<&MergeRequest>) -> String {
    let label = link.label();

    merge_request.map_or(label.clone(), |details| {
        format!("{label} {}", details.title)
    })
}
