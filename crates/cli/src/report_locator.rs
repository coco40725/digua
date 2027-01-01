use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use crate::serve_record::{SERVE_STATE_VARIABLE, ServeRecord};
use crate::user_dirs::UserDirs;

const HOW_TO_PASS_REPORT: &str = "pass --report <report folder>";

/// 沒給 `--report` 時要讀哪份報告：面板所屬的 serve 開著的那份，或本機唯一一個 serve 開著的那份。
pub fn resolve_report_folder(explicit: Option<&Path>) -> Result<PathBuf, String> {
    if let Some(report_folder) = explicit {
        return Ok(report_folder.to_path_buf());
    }

    let own_record = std::env::var_os(SERVE_STATE_VARIABLE)
        .map(PathBuf::from)
        .and_then(|state_path| state_path.parent().and_then(ServeRecord::find_live));
    let live_records = UserDirs::load().map_or_else(
        |_| Vec::new(),
        |user_dirs| list_live_records(&user_dirs.serve_folder()),
    );

    select_report_folder(own_record.as_ref(), &live_records, &|folder| {
        folder.is_dir()
    })
}

fn list_live_records(serve_folder: &Path) -> Vec<ServeRecord> {
    let Ok(entries) = std::fs::read_dir(serve_folder) else {
        return Vec::new();
    };

    entries
        .flatten()
        .filter(|entry| !entry.file_name().to_string_lossy().starts_with('.'))
        .filter_map(|entry| ServeRecord::find_live(&entry.path()))
        .collect()
}

fn select_report_folder(
    own_record: Option<&ServeRecord>,
    live_records: &[ServeRecord],
    is_folder: &dyn Fn(&Path) -> bool,
) -> Result<PathBuf, String> {
    if let Some(record) = own_record {
        return select_own_report(record, is_folder);
    }

    let opened_folders: BTreeSet<&PathBuf> = live_records
        .iter()
        .filter_map(|record| record.report.as_ref())
        .filter(|folder| is_folder(folder))
        .collect();

    match opened_folders.into_iter().collect::<Vec<_>>().as_slice() {
        [] => Err(format!(
            "no running digua serve has a report open; {HOW_TO_PASS_REPORT}, or start digua serve and open a report"
        )),
        [only] => Ok((*only).clone()),
        several => Err(describe_several(live_records, several.len())),
    }
}

fn select_own_report(
    record: &ServeRecord,
    is_folder: &dyn Fn(&Path) -> bool,
) -> Result<PathBuf, String> {
    let address = record.describe_address();

    match &record.report {
        Some(folder) if is_folder(folder) => Ok(folder.clone()),
        Some(folder) => Err(format!(
            "the report {} open in digua serve at {address} no longer exists; open another one there, or {HOW_TO_PASS_REPORT}",
            folder.display()
        )),
        None => Err(format!(
            "digua serve at {address} has no report open yet; pick one on its start page, or {HOW_TO_PASS_REPORT}"
        )),
    }
}

fn describe_several(live_records: &[ServeRecord], folder_count: usize) -> String {
    let listed: Vec<String> = live_records
        .iter()
        .filter_map(|record| {
            let folder = record.report.as_ref()?;

            Some(format!(
                "  {} {}",
                record.describe_address(),
                folder.display()
            ))
        })
        .collect();

    format!(
        "{folder_count} running digua serve instances have different reports open; {HOW_TO_PASS_REPORT}:\n{}",
        listed.join("\n")
    )
}

#[cfg(test)]
fn create_record(port: u16, report: Option<&str>) -> ServeRecord {
    ServeRecord {
        pid: u32::from(port),
        port,
        report: report.map(PathBuf::from),
    }
}

#[cfg(test)]
fn is_present(_folder: &Path) -> bool {
    true
}

/// 功能：用指令查報告
/// 規則：沒指定報告時，指令讀正在開著的那份
#[cfg(test)]
mod open_report_default_tests {
    use super::*;

    /// 有用 `--report` 指定就讀指定的
    #[test]
    fn an_explicit_report_wins_over_everything() {
        assert_eq!(
            resolve_report_folder(Some(Path::new("/reports/explicit"))),
            Ok(PathBuf::from("/reports/explicit"))
        );
    }

    /// 同時開了兩個 digua serve，在終端機面板裡讀自己這邊的報告
    #[test]
    fn the_terminal_s_own_serve_wins_over_other_instances() {
        let own = create_record(5310, Some("/reports/own"));
        let others = [create_record(5311, Some("/reports/other"))];

        assert_eq!(
            select_report_folder(Some(&own), &others, &is_present),
            Ok(PathBuf::from("/reports/own"))
        );
    }

    /// 在外面的終端機，只有一個 digua serve 開著報告，就讀那一份
    #[test]
    fn outside_the_panel_the_only_opened_report_is_used() {
        let others = [
            create_record(5310, None),
            create_record(5311, Some("/reports/shop")),
        ];

        assert_eq!(
            select_report_folder(None, &others, &is_present),
            Ok(PathBuf::from("/reports/shop"))
        );
    }

    /// 兩個 digua serve 開同一份報告，直接讀，不用指定
    #[test]
    fn two_instances_on_the_same_report_are_not_ambiguous() {
        let others = [
            create_record(5310, Some("/reports/shop")),
            create_record(5311, Some("/reports/shop")),
        ];

        assert_eq!(
            select_report_folder(None, &others, &is_present),
            Ok(PathBuf::from("/reports/shop"))
        );
    }
}

/// 功能：用指令查報告
/// 規則：找不到或不確定要讀哪份報告時，說明怎麼指定
#[cfg(test)]
mod report_choice_tests {
    use super::*;

    /// 這邊還沒打開報告，訊息給出網址去打開，也提到 `--report`，不會去讀別人的
    #[test]
    fn the_terminal_s_own_serve_without_a_report_says_where_to_open_one() {
        let own = create_record(5310, None);
        let others = [create_record(5311, Some("/reports/other"))];
        let message = select_report_folder(Some(&own), &others, &is_present).unwrap_err();

        assert!(message.contains("http://127.0.0.1:5310/"), "{message}");
        assert!(message.contains("--report"), "{message}");
    }

    /// 報告資料夾被刪了就不用，訊息寫出是哪個資料夾
    #[test]
    fn a_report_folder_that_was_removed_is_not_used() {
        let own = create_record(5310, Some("/reports/gone"));
        let message = select_report_folder(Some(&own), &[], &is_missing).unwrap_err();

        assert!(message.contains("/reports/gone"), "{message}");
        assert!(
            select_report_folder(
                None,
                &[create_record(5311, Some("/reports/gone"))],
                &is_missing
            )
            .is_err()
        );
    }

    /// 開著 `shop` 和 `billing` 兩份不同的報告，請你用 `--report` 指定，並列出有哪些
    #[test]
    fn different_reports_in_several_instances_ask_for_report_and_list_them() {
        let others = [
            create_record(5310, Some("/reports/shop")),
            create_record(5311, Some("/reports/billing")),
        ];
        let message = select_report_folder(None, &others, &is_present).unwrap_err();

        assert!(message.contains("--report"), "{message}");
        assert!(
            message.contains("http://127.0.0.1:5311/ /reports/billing"),
            "{message}"
        );
    }

    /// 沒有開著的 digua serve，訊息說可以先開，或用 `--report`
    #[test]
    fn without_any_serve_the_message_says_how_to_pass_report() {
        let message = select_report_folder(None, &[], &is_present).unwrap_err();

        assert!(message.contains("--report"), "{message}");
        assert!(message.contains("digua serve"), "{message}");
    }

    fn is_missing(_folder: &Path) -> bool {
        false
    }
}
