use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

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
    let output = Command::new("git")
        .env("GIT_TERMINAL_PROMPT", "0")
        .arg("-C")
        .arg(repository)
        .args(["show", &spec])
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

pub fn export_tree(repository: &Path, revision: &str, destination: &Path) -> Result<(), String> {
    let mut archive = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args(["archive", "--format=tar", revision])
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|error| format!("git archive could not start: {error}"))?;
    let archive_output = archive
        .stdout
        .take()
        .ok_or_else(|| "git archive produced no output".to_owned())?;
    let extract_status = Command::new("tar")
        .arg("-x")
        .arg("-C")
        .arg(destination)
        .stdin(Stdio::from(archive_output))
        .status()
        .map_err(|error| format!("tar could not start: {error}"))?;
    let archive_status = archive
        .wait()
        .map_err(|error| format!("git archive did not finish: {error}"))?;

    if archive_status.success() && extract_status.success() {
        return Ok(());
    }

    Err(format!("exporting {revision} failed"))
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

pub fn fetch_branches(repository: &Path, branch_names: &[String]) -> Result<(), String> {
    let fetch_arguments: Vec<&str> = ["fetch", "--quiet", "origin"]
        .into_iter()
        .chain(branch_names.iter().map(String::as_str))
        .collect();

    run_git(repository, &fetch_arguments).map(|_| ())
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
) -> Result<(), String> {
    let refspec = format!("+{remote_ref}:{local_ref}");

    run_git(repository, &["fetch", "--quiet", "origin", &refspec]).map(|_| ())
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
