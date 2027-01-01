use std::ffi::OsStr;

use serde::Serialize;

use crate::program_search::find_executable_on_path;

#[cfg(not(windows))]
const FALLBACK_SHELL: &str = "/bin/sh";
#[cfg(windows)]
const FALLBACK_SHELL: &str = "cmd.exe";

const AGENT_PRESETS: [(&str, &str, &str, &str); 2] = [
    ("agy", "Antigravity (agy)", "agy", "agy --effort low"),
    ("claude", "Claude Code", "claude", "claude"),
];

/// 終端機啟動選單裡的一個選項：常見的 CLI agent 或使用者系統 shell。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TerminalPreset {
    pub id: String,
    pub label: String,
    pub command: String,
    pub installed: bool,
}

impl TerminalPreset {
    pub fn list_available(search_path: Option<&OsStr>, user_shell: Option<&OsStr>) -> Vec<Self> {
        let mut presets: Vec<Self> = AGENT_PRESETS
            .iter()
            .map(|&(id, label, binary, command)| {
                create_agent_preset(id, label, binary, command, search_path)
            })
            .collect();

        presets.push(create_shell_preset(user_shell));

        presets
    }
}

fn create_agent_preset(
    id: &str,
    label: &str,
    binary: &str,
    command: &str,
    search_path: Option<&OsStr>,
) -> TerminalPreset {
    let installed = find_executable_on_path(binary, search_path).is_some();

    TerminalPreset {
        id: id.to_owned(),
        label: label.to_owned(),
        command: command.to_owned(),
        installed,
    }
}

fn create_shell_preset(user_shell: Option<&OsStr>) -> TerminalPreset {
    let shell = user_shell
        .and_then(OsStr::to_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(FALLBACK_SHELL);

    TerminalPreset {
        id: "shell".to_owned(),
        label: "Shell".to_owned(),
        command: shell.to_owned(),
        installed: true,
    }
}

/// 功能：終端機面板
/// 規則：沒指定指令時等使用者選，並列出已安裝的 agent 和 shell
#[cfg(test)]
mod terminal_choices_tests {
    #[cfg(unix)]
    use std::ffi::OsString;
    #[cfg(unix)]
    use std::path::Path;

    use super::*;

    /// 只裝了 agy 時，agy 和 shell 標成可用；shell 用使用者自己的 `/bin/zsh`
    #[test]
    #[cfg(unix)]
    fn installed_agents_are_marked_and_shell_is_always_available() {
        let folder = tempfile::tempdir().unwrap();
        let search_path = OsString::from(folder.path());

        create_program(folder.path(), "agy", 0o755);
        create_program(folder.path(), "claude", 0o644);

        let presets =
            TerminalPreset::list_available(Some(&search_path), Some(OsStr::new("/bin/zsh")));
        let installed_ids: Vec<&str> = presets
            .iter()
            .filter(|preset| preset.installed)
            .map(|preset| preset.id.as_str())
            .collect();
        let shell = presets.iter().find(|preset| preset.id == "shell").unwrap();

        assert_eq!(installed_ids, ["agy", "shell"]);
        assert_eq!(shell.command, "/bin/zsh");
    }

    /// 兩個 agent 都列出來，選了分別執行 `agy --effort low` 和 `claude`
    #[test]
    fn each_agent_choice_runs_its_own_command() {
        let presets = TerminalPreset::list_available(None, None);
        let agent_commands: Vec<(&str, &str)> = presets
            .iter()
            .filter(|preset| preset.id != "shell")
            .map(|preset| (preset.id.as_str(), preset.command.as_str()))
            .collect();

        assert_eq!(
            agent_commands,
            [("agy", "agy --effort low"), ("claude", "claude")]
        );
    }

    /// 沒設定自己的 shell，就列系統預設的
    #[test]
    fn without_a_user_shell_the_fallback_shell_is_listed() {
        let presets = TerminalPreset::list_available(None, Some(OsStr::new("  ")));
        let shell = presets.iter().find(|preset| preset.id == "shell").unwrap();

        assert_eq!(shell.command, FALLBACK_SHELL);
        assert!(shell.installed);
    }

    #[cfg(unix)]
    fn create_program(folder: &Path, name: &str, mode: u32) {
        let program = folder.join(name);

        std::fs::write(&program, "#!/bin/sh\n").unwrap();
        std::fs::set_permissions(
            &program,
            <std::fs::Permissions as std::os::unix::fs::PermissionsExt>::from_mode(mode),
        )
        .unwrap();
    }
}
