#[cfg(unix)]
use std::collections::BTreeMap;
use std::process::{Command, Stdio};

/// 請一個程式和它開出來的所有程式結束；Unix 送 SIGTERM，讓 git 有機會清掉自己的 lock 檔。
pub fn stop_process_tree(root_process_id: u32) {
    if let Err(message) = send_stop_request(root_process_id) {
        eprintln!("digua serve: {message}");
    }
}

#[cfg(unix)]
fn send_stop_request(root_process_id: u32) -> Result<(), String> {
    use rustix::process::{Pid, Signal, kill_process};

    let listed = list_descendants(root_process_id);
    let descendants = listed.as_deref().unwrap_or_default();

    for process_id in std::iter::once(&root_process_id).chain(descendants) {
        let native_id = i32::try_from(*process_id).ok().and_then(Pid::from_raw);

        if let Some(pid) = native_id {
            let _ = kill_process(pid, Signal::TERM);
        }
    }

    listed.map(|_| ())
}

#[cfg(not(unix))]
fn send_stop_request(root_process_id: u32) -> Result<(), String> {
    Command::new("taskkill")
        .args(["/T", "/F", "/PID", &root_process_id.to_string()])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|_| ())
        .map_err(|error| format!("taskkill could not start: {error}"))
}

#[cfg(unix)]
fn list_descendants(root_process_id: u32) -> Result<Vec<u32>, String> {
    let output = Command::new("ps")
        .args(["-A", "-o", "pid=,ppid="])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .map_err(|error| format!("ps could not start, so only the main process stops: {error}"))?;
    let process_table = String::from_utf8_lossy(&output.stdout);

    Ok(parse_descendants(&process_table, root_process_id))
}

#[cfg(unix)]
fn parse_descendants(process_table: &str, root_process_id: u32) -> Vec<u32> {
    let mut children_by_parent: BTreeMap<u32, Vec<u32>> = BTreeMap::new();

    for (process_id, parent_id) in process_table.lines().filter_map(parse_process_line) {
        children_by_parent
            .entry(parent_id)
            .or_default()
            .push(process_id);
    }

    let mut descendants = Vec::new();
    let mut unvisited = vec![root_process_id];

    while let Some(parent_id) = unvisited.pop() {
        let children = children_by_parent.remove(&parent_id).unwrap_or_default();

        unvisited.extend(&children);
        descendants.extend(children);
    }

    descendants
}

#[cfg(unix)]
fn parse_process_line(process_line: &str) -> Option<(u32, u32)> {
    let mut columns = process_line.split_whitespace();
    let process_id = columns.next()?.parse().ok()?;
    let parent_id = columns.next()?.parse().ok()?;

    Some((process_id, parent_id))
}

/// 功能：執行和取消分析
/// 規則：取消分析會停掉它開的所有程式，之後可以再開始新的分析
#[cfg(all(test, unix))]
mod cancelled_analysis_tests {
    use super::*;

    /// 程式 10 開了 11，11 又開了 12：兩個都列進要停的，其他程式不列
    #[test]
    fn children_and_grandchildren_are_listed_and_other_processes_are_not() {
        let process_table = "    1     0\n   10     1\n   11    10\n   12    11\n   20     1\n";

        let mut descendants = parse_descendants(process_table, 10);

        descendants.sort_unstable();

        assert_eq!(descendants, [11, 12]);
    }
}
