use std::path::{Path, PathBuf};

const REPORTS_FOLDER: &str = "reports";
const FNV_OFFSET: u64 = 0xcbf2_9ce4_8422_2325;
const FNV_PRIME: u64 = 0x0000_0100_0000_01b3;
const PATH_HASH_DIGITS: usize = 10;
const MAX_SLUG_CHARS: usize = 80;

pub fn compute_report_folder(cache_root: &Path, repository: &Path, change_label: &str) -> PathBuf {
    compute_project_folder(cache_root, repository).join(change_label)
}

pub fn compute_project_folder(cache_root: &Path, repository: &Path) -> PathBuf {
    let repository_name = repository.file_name().map_or_else(
        || "repo".to_owned(),
        |name| name.to_string_lossy().into_owned(),
    );
    let repository_key = format!(
        "{}-{}",
        format_slug(&repository_name),
        compute_path_hash(repository)
    );

    cache_root.join(REPORTS_FOLDER).join(repository_key)
}

pub fn format_change_label(merge_request: Option<u64>, head: &str) -> String {
    match merge_request {
        Some(number) => format!("mr-{number}"),
        None => format!("branch-{}", format_slug(head)),
    }
}

pub fn format_architecture_label(head: &str) -> String {
    format!("architecture-{}", format_slug(head))
}

pub fn list_fetched_branches(revisions: &[&str]) -> Vec<String> {
    let mut branch_names: Vec<String> = revisions
        .iter()
        .filter_map(|revision| revision.strip_prefix("origin/"))
        .filter(|branch_name| !branch_name.is_empty())
        .map(str::to_owned)
        .collect();

    branch_names.dedup();

    branch_names
}

fn compute_path_hash(repository: &Path) -> String {
    let digest = repository
        .to_string_lossy()
        .bytes()
        .fold(FNV_OFFSET, |hash, byte| {
            (hash ^ u64::from(byte)).wrapping_mul(FNV_PRIME)
        });
    let hex_digest = format!("{digest:016x}");

    hex_digest[..PATH_HASH_DIGITS].to_owned()
}

fn format_slug(text: &str) -> String {
    let replaced: String = text
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '.' | '_' | '-') {
                character
            } else {
                '-'
            }
        })
        .take(MAX_SLUG_CHARS)
        .collect();
    let trimmed = replaced.trim_matches(|character| matches!(character, '-' | '.'));

    if trimmed.is_empty() {
        return "change".to_owned();
    }

    trimmed.to_owned()
}

/// 功能：執行和取消分析
/// 規則：不同專案、不同改動的報告各存各的，不會互相蓋掉
#[cfg(test)]
mod separate_reports_tests {
    use super::*;

    /// `shop` 的 12 號 MR 存在 `shop` 專案底下的 `mr-12`
    #[test]
    fn the_folder_is_named_after_the_repo_and_the_change() {
        let folder = compute_report_folder(
            Path::new("/cache/digua"),
            Path::new("/home/coco/shop"),
            "mr-12",
        );
        let repository_key = folder
            .parent()
            .and_then(Path::file_name)
            .map_or_else(String::new, |name| name.to_string_lossy().into_owned());

        assert!(folder.starts_with("/cache/digua/reports"));
        assert!(folder.ends_with("mr-12"));
        assert!(repository_key.starts_with("shop-"), "{repository_key}");
        assert_eq!(repository_key.len(), "shop-".len() + PATH_HASH_DIGITS);
    }

    /// 兩個都叫 `shop`、位置不同的 repo，報告存在不同資料夾
    #[test]
    fn two_repos_with_the_same_name_get_different_folders() {
        let first = compute_report_folder(Path::new("/c"), Path::new("/work/a/shop"), "mr-1");
        let second = compute_report_folder(Path::new("/c"), Path::new("/work/b/shop"), "mr-1");
        let again = compute_report_folder(Path::new("/c"), Path::new("/work/a/shop"), "mr-1");

        assert_ne!(first, second);
        assert_eq!(first, again);
    }

    /// MR 用編號命名，branch 名稱裡的特殊字元換成 `-`
    #[test]
    fn merge_requests_use_their_number_and_branches_a_safe_slug() {
        assert_eq!(format_change_label(Some(12), "origin/feature/x"), "mr-12");
        assert_eq!(
            format_change_label(None, "origin/feature/登入 x"),
            "branch-origin-feature----x"
        );
        assert_eq!(format_change_label(None, "../.."), "branch-change");
    }
}

/// 功能：執行和取消分析
/// 規則：分析前只向 origin 更新用到的遠端 branch
#[cfg(test)]
mod updated_branches_tests {
    use super::*;

    /// `origin/main`、`origin/feature/x` 會更新，本機 branch 不會；兩邊是同一個就只抓一次
    #[test]
    fn only_origin_branches_are_fetched() {
        assert_eq!(
            list_fetched_branches(&["origin/main", "feature-local", "origin/feature/x"]),
            ["main", "feature/x"]
        );
        assert_eq!(
            list_fetched_branches(&["origin/main", "origin/main"]),
            ["main"]
        );
    }
}

/// 不是規則：計算細節
#[cfg(test)]
mod calculation_tests {
    use super::*;

    #[test]
    fn the_path_hash_is_fnv1a_so_it_stays_the_same_across_builds() {
        assert_eq!(compute_path_hash(Path::new("a")), "af63dc4c86");
    }
}
