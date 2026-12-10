use std::ffi::{OsStr, OsString};
use std::path::Path;

use crate::program_search::find_executable_on_path;

const PREFERRED_PROGRAM: &str = "claude";
#[cfg(not(windows))]
const FALLBACK_SHELL: &str = "/bin/sh";
#[cfg(windows)]
const FALLBACK_SHELL: &str = "cmd.exe";
const WINDOWS_PROGRAM_EXTENSIONS: [&str; 3] = ["exe", "cmd", "bat"];
const PLUGIN_DIR_FLAG: &str = "--plugin-dir";

/// 終端機面板裡要跑的程式、參數，與 serve 另外交給它的環境變數。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TerminalCommand {
    pub program: String,
    pub arguments: Vec<String>,
    pub environment: Vec<(String, OsString)>,
}

impl TerminalCommand {
    pub fn resolve(
        override_command: Option<&str>,
        search_path: Option<&OsStr>,
        user_shell: Option<&OsStr>,
    ) -> Self {
        if let Some(command) = override_command.and_then(Self::parse) {
            return command;
        }

        if find_executable_on_path(PREFERRED_PROGRAM, search_path).is_some() {
            return Self::parse(PREFERRED_PROGRAM).unwrap_or_else(create_fallback_shell);
        }

        user_shell
            .and_then(OsStr::to_str)
            .and_then(Self::parse)
            .unwrap_or_else(create_fallback_shell)
    }

    pub fn parse(command_line: &str) -> Option<Self> {
        let mut words = command_line.split_whitespace().map(str::to_owned);
        let program = words.next()?;

        Some(Self {
            program,
            arguments: words.collect(),
            environment: Vec::new(),
        })
    }

    pub fn add_claude_plugin(&mut self, plugin_folder: &Path) {
        if is_claude(Path::new(&self.program)) {
            self.arguments.push(PLUGIN_DIR_FLAG.to_owned());
            self.arguments.push(plugin_folder.display().to_string());
        }
    }

    pub fn describe(&self) -> String {
        [self.program.as_str()]
            .into_iter()
            .chain(self.arguments.iter().map(String::as_str))
            .collect::<Vec<_>>()
            .join(" ")
    }
}

fn create_fallback_shell() -> TerminalCommand {
    TerminalCommand {
        program: FALLBACK_SHELL.to_owned(),
        arguments: Vec::new(),
        environment: Vec::new(),
    }
}

fn is_claude(program: &Path) -> bool {
    let has_program_extension = program.extension().is_some_and(|extension| {
        WINDOWS_PROGRAM_EXTENSIONS
            .iter()
            .any(|known| extension.eq_ignore_ascii_case(known))
    });
    let name = if has_program_extension {
        program.file_stem()
    } else {
        program.file_name()
    };

    name == Some(OsStr::new(PREFERRED_PROGRAM))
}

#[cfg(test)]
mod tests {
    #[cfg(unix)]
    use std::ffi::OsString;

    use super::*;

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

    #[test]
    #[cfg(unix)]
    fn claude_on_the_path_is_preferred_over_the_shell() {
        let folder = tempfile::tempdir().unwrap();
        let search_path = OsString::from(folder.path());

        create_program(folder.path(), "claude", 0o755);

        let command =
            TerminalCommand::resolve(None, Some(&search_path), Some(OsStr::new("/bin/zsh")));

        assert_eq!(command.describe(), "claude");
    }

    #[test]
    #[cfg(unix)]
    fn a_claude_file_that_cannot_run_falls_back_to_the_user_shell() {
        let folder = tempfile::tempdir().unwrap();
        let search_path = OsString::from(folder.path());

        create_program(folder.path(), "claude", 0o644);

        let command =
            TerminalCommand::resolve(None, Some(&search_path), Some(OsStr::new("/bin/zsh")));

        assert_eq!(command.describe(), "/bin/zsh");
    }

    #[test]
    #[cfg(unix)]
    fn an_override_wins_and_keeps_its_arguments() {
        let folder = tempfile::tempdir().unwrap();
        let search_path = OsString::from(folder.path());

        create_program(folder.path(), "claude", 0o755);

        let command = TerminalCommand::resolve(
            Some("bash  --norc -i"),
            Some(&search_path),
            Some(OsStr::new("/bin/zsh")),
        );

        assert_eq!(command.program, "bash");
        assert_eq!(command.arguments, ["--norc", "-i"]);
    }

    #[test]
    fn without_claude_or_a_shell_the_system_shell_runs() {
        let command = TerminalCommand::resolve(Some("  "), None, None);

        assert_eq!(command.describe(), FALLBACK_SHELL);
    }

    #[test]
    fn only_claude_gets_the_digua_plugin() {
        let plugin_folder = Path::new("/cache/digua/serve/7/claude-plugin");
        let mut claude =
            TerminalCommand::resolve(Some("/usr/local/bin/claude --model opus"), None, None);
        let mut shell = TerminalCommand::resolve(Some("bash -i"), None, None);

        claude.add_claude_plugin(plugin_folder);
        shell.add_claude_plugin(plugin_folder);

        assert_eq!(
            claude.describe(),
            "/usr/local/bin/claude --model opus --plugin-dir /cache/digua/serve/7/claude-plugin"
        );
        assert_eq!(shell.describe(), "bash -i");
    }

    #[test]
    fn claude_installed_as_a_windows_program_also_gets_the_plugin() {
        let plugin_folder = Path::new("plugin");
        let mut claude = TerminalCommand::resolve(Some("claude.CMD"), None, None);
        let mut lookalike = TerminalCommand::resolve(Some("claude.sh"), None, None);

        claude.add_claude_plugin(plugin_folder);
        lookalike.add_claude_plugin(plugin_folder);

        assert_eq!(claude.describe(), "claude.CMD --plugin-dir plugin");
        assert_eq!(lookalike.describe(), "claude.sh");
    }
}
