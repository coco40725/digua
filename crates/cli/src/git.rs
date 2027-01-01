use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use crate::cancel_signal::CancelSignal;

const WHOLE_FILE_CONTEXT_LINES: u32 = 1_000_000;
const MISSING_EXIT_CODE: i32 = 1;
const MISSING_OBJECT_EXIT_CODE: i32 = 128;

pub fn resolve_commit(repository: &Path, revision: &str) -> Result<String, String> {
    let commit_revision = format!("{revision}^{{commit}}");
    let output = run_git(repository, &["rev-parse", "--verify", &commit_revision])
        .map_err(|message| format!("{revision} is not a commit in this repo ({message})"))?;

    Ok(output.trim().to_owned())
}

pub fn count_new_commits(repository: &Path, known: &str, latest: &str) -> Result<u64, String> {
    let range = format!("{known}..{latest}");
    let output = run_git(repository, &["rev-list", "--count", &range])?;

    output
        .trim()
        .parse()
        .map_err(|error| format!("git rev-list --count answered {output:?}: {error}"))
}

pub fn find_merge_base(repository: &Path, base: &str, head: &str) -> Result<String, String> {
    let output = run_git(repository, &["merge-base", base, head])?;

    Ok(output.trim().to_owned())
}

pub fn load_repository_diff(repository: &Path, base: &str, head: &str) -> Result<String, String> {
    let context_lines = format!("--unified={WHOLE_FILE_CONTEXT_LINES}");

    run_git(
        repository,
        &[
            "diff",
            "--no-color",
            "--no-renames",
            "--no-ext-diff",
            &context_lines,
            base,
            head,
        ],
    )
}

pub fn list_tracked_paths(repository: &Path, revision: &str) -> Result<Vec<String>, String> {
    let output = run_git(
        repository,
        &["ls-tree", "-r", "-z", "--name-only", revision],
    )?;

    Ok(output
        .split('\0')
        .filter(|tracked_path| !tracked_path.is_empty())
        .map(str::to_owned)
        .collect())
}

pub fn load_file_at_commit(
    repository: &Path,
    revision: &str,
    relative_path: &str,
) -> Result<Option<String>, String> {
    let spec = format!("{revision}:{relative_path}");

    run_git_present(repository, &["show", &spec])
}

pub fn find_commit_time(repository: &Path, commit: &str) -> Result<Option<u64>, String> {
    let Some(output) = run_git_present(repository, &["log", "-1", "--format=%ct", commit])? else {
        return Ok(None);
    };

    output
        .trim()
        .parse()
        .map(Some)
        .map_err(|error| format!("git log --format=%ct answered {output:?}: {error}"))
}

pub fn export_tree(
    repository: &Path,
    revision: &str,
    destination: &Path,
    cancel_signal: &CancelSignal,
) -> Result<(), String> {
    let mut command = Command::new("git");

    command
        .arg("-C")
        .arg(repository)
        .args(["archive", "--format=tar", revision])
        .stdout(Stdio::piped());

    let mut archive = cancel_signal
        .spawn(&mut command)
        .map_err(|error| format!("git archive could not start: {error}"))?;
    let archive_output = archive
        .stdout
        .take()
        .ok_or_else(|| "git archive produced no output".to_owned())?;
    let unpacked = extract_archive(archive_output, destination);

    cancel_signal.finish_process();

    let archive_status = archive
        .wait()
        .map_err(|error| format!("git archive did not finish: {error}"))?;

    match (unpacked, archive_status.success()) {
        (Ok(()), true) => Ok(()),
        (Err(error), _) => Err(format!("exporting {revision} failed: {error}")),
        (Ok(()), false) => Err(format!("exporting {revision} failed")),
    }
}

/// 解完還要讀到底：`tar` 看到結尾記號就停，這時關掉管線，`git archive` 還沒寫完的補白會讓它被 SIGPIPE 中斷。
fn extract_archive(mut archive_output: impl Read, destination: &Path) -> io::Result<()> {
    tar::Archive::new(&mut archive_output).unpack(destination)?;
    io::copy(&mut archive_output, &mut io::sink())?;

    Ok(())
}

pub fn find_toplevel(folder: &Path) -> Result<PathBuf, String> {
    let output = run_git(folder, &["rev-parse", "--show-toplevel"])
        .map_err(|message| format!("{} is not a git repo: {message}", folder.display()))?;

    Ok(PathBuf::from(output.trim()))
}

pub fn find_origin_url(repository: &Path) -> Result<Option<String>, String> {
    let output = run_git_optional(repository, &["config", "--get", "remote.origin.url"])?;

    Ok(output.map(|url| url.trim().to_owned()))
}

pub fn find_origin_head(repository: &Path) -> Result<Option<String>, String> {
    let output = run_git_optional(
        repository,
        &[
            "symbolic-ref",
            "--quiet",
            "--short",
            "refs/remotes/origin/HEAD",
        ],
    )?;

    Ok(output.map(|branch_name| branch_name.trim().to_owned()))
}

pub fn load_branch_refs(repository: &Path) -> Result<String, String> {
    run_git(
        repository,
        &[
            "for-each-ref",
            "--sort=-committerdate",
            "--format=%(refname)",
            "refs/remotes/origin",
            "refs/heads",
        ],
    )
}

pub fn fetch_branches(
    repository: &Path,
    branch_names: &[String],
    cancel_signal: &CancelSignal,
) -> Result<(), String> {
    let branch_refs: Vec<&str> = branch_names.iter().map(String::as_str).collect();

    run_fetch(repository, &branch_refs, cancel_signal)
}

fn run_git_optional(repository: &Path, arguments: &[&str]) -> Result<Option<String>, String> {
    let output = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args(arguments)
        .output()
        .map_err(|error| format!("git could not start: {error}"))?;

    if output.status.code() == Some(MISSING_EXIT_CODE) {
        return Ok(None);
    }

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_owned());
    }

    Ok(Some(String::from_utf8_lossy(&output.stdout).into_owned()))
}

pub fn fetch_merge_request(
    repository: &Path,
    remote_ref: &str,
    local_ref: &str,
    cancel_signal: &CancelSignal,
) -> Result<(), String> {
    let refspec = format!("+{remote_ref}:{local_ref}");

    run_fetch(repository, &[&refspec], cancel_signal)
}

fn run_fetch(
    repository: &Path,
    refspecs: &[&str],
    cancel_signal: &CancelSignal,
) -> Result<(), String> {
    let mut command = Command::new("git");

    command
        .env("GIT_TERMINAL_PROMPT", "0")
        .arg("-C")
        .arg(repository)
        .args(["fetch", "--quiet", "origin"])
        .args(refspecs)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

    let mut fetch = cancel_signal
        .spawn(&mut command)
        .map_err(|error| format!("git could not start: {error}"))?;
    let fetch_messages = fetch
        .stderr
        .take()
        .ok_or_else(|| "git fetch has no stderr".to_owned())?;
    let (status, message_bytes) = cancel_signal
        .wait_output(fetch, fetch_messages)
        .map_err(|error| format!("git fetch did not finish: {error}"))?;

    if status.success() {
        return Ok(());
    }

    Err(String::from_utf8_lossy(&message_bytes).trim().to_owned())
}

pub fn find_merging_commit(
    repository: &Path,
    head: &str,
    base: &str,
) -> Result<Option<String>, String> {
    let range = format!("{head}..{base}");
    let merge_commits = run_git(
        repository,
        &[
            "rev-list",
            "--ancestry-path",
            "--merges",
            "--reverse",
            &range,
        ],
    )?;

    Ok(merge_commits.lines().next().map(str::to_owned))
}

pub fn add_safe_directory(repository: &Path) -> Result<(), String> {
    let output = Command::new("git")
        .args(["config", "--global", "--add", "safe.directory"])
        .arg(repository)
        .output()
        .map_err(|error| format!("git could not start: {error}"))?;

    if output.status.success() {
        return Ok(());
    }

    Err(String::from_utf8_lossy(&output.stderr).trim().to_owned())
}

fn run_git_present(repository: &Path, arguments: &[&str]) -> Result<Option<String>, String> {
    let output = Command::new("git")
        .env("GIT_TERMINAL_PROMPT", "0")
        .arg("-C")
        .arg(repository)
        .args(arguments)
        .output()
        .map_err(|error| format!("git could not start: {error}"))?;

    if output.status.code() == Some(MISSING_OBJECT_EXIT_CODE) {
        return Ok(None);
    }

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_owned());
    }

    Ok(Some(String::from_utf8_lossy(&output.stdout).into_owned()))
}

fn run_git(repository: &Path, arguments: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .env("GIT_TERMINAL_PROMPT", "0")
        .arg("-C")
        .arg(repository)
        .args(arguments)
        .output()
        .map_err(|error| format!("git could not start: {error}"))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_owned());
    }

    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

#[cfg(test)]
const CHINESE_DOC: &str = "docs/控制台 API 紀錄 2026-03-20.md";

#[cfg(test)]
const DOC_TEXT: &str = "紀錄";

#[cfg(test)]
fn create_committed_file(repository: &Path, relative_path: &str) {
    let file_path = repository.join(relative_path);
    let commit_steps: [&[&str]; 3] = [
        &["init", "--quiet"],
        &["add", "."],
        &[
            "-c",
            "user.name=digua",
            "-c",
            "user.email=digua@example.com",
            "commit",
            "--quiet",
            "-m",
            "docs",
        ],
    ];

    std::fs::create_dir_all(file_path.parent().unwrap()).unwrap();
    std::fs::write(&file_path, DOC_TEXT).unwrap();

    for arguments in commit_steps {
        run_git(repository, arguments).unwrap();
    }
}

/// 功能：執行和取消分析
/// 規則：中文檔名的檔案也能分析
#[cfg(test)]
mod chinese_file_names_tests {
    use super::*;

    /// 中文檔名的文件匯出後，檔名和內容都不變
    #[test]
    fn a_file_with_a_chinese_name_is_exported_under_the_same_name() {
        let repository = tempfile::tempdir().unwrap();
        let destination = tempfile::tempdir().unwrap();

        create_committed_file(repository.path(), CHINESE_DOC);
        export_tree(
            repository.path(),
            "HEAD",
            destination.path(),
            &CancelSignal::default(),
        )
        .unwrap();

        assert_eq!(
            std::fs::read_to_string(destination.path().join(CHINESE_DOC)).unwrap(),
            DOC_TEXT
        );
    }
}

/// 功能：執行和取消分析
/// 規則：電腦再忙，匯出程式也不會中途失敗
#[cfg(test)]
mod archive_ending_tests {
    use super::*;

    /// 檔案都解開後，git 還有 10240 個位元組的結尾沒送完：全部讀完才結束
    #[test]
    fn the_padding_after_the_last_file_is_read_to_the_end() {
        let destination = tempfile::tempdir().unwrap();
        let mut builder = tar::Builder::new(Vec::new());
        let mut header = tar::Header::new_gnu();

        header.set_size(DOC_TEXT.len() as u64);
        header.set_mode(0o644);
        builder
            .append_data(&mut header, CHINESE_DOC, DOC_TEXT.as_bytes())
            .unwrap();

        let mut archive = builder.into_inner().unwrap();

        archive.extend([0; 10_240]);

        let mut unread = archive.as_slice();

        extract_archive(&mut unread, destination.path()).unwrap();

        assert!(destination.path().join(CHINESE_DOC).exists());
        assert_eq!(unread.len(), 0);
    }
}

/// 功能：最近開過的報告
/// 規則：報告標出 branch、commit 和 commit 的時間
#[cfg(test)]
mod commit_labels_tests {
    use super::*;

    /// commit 已經不在 repo 裡就沒有時間，不會出錯
    #[test]
    fn a_commit_time_is_read_and_a_missing_commit_has_none() {
        let repository = tempfile::tempdir().unwrap();

        create_committed_file(repository.path(), CHINESE_DOC);

        let head = resolve_commit(repository.path(), "HEAD").unwrap();
        let committed_at = find_commit_time(repository.path(), &head).unwrap();
        let missing_commit = "0123456789abcdef0123456789abcdef01234567";

        assert!(committed_at.is_some_and(|seconds| seconds > 1_600_000_000));
        assert_eq!(
            find_commit_time(repository.path(), missing_commit).unwrap(),
            None
        );
    }
}
