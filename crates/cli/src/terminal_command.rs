use std::ffi::{OsStr, OsString};
use std::os::unix::fs::PermissionsExt;
use std::path::Path;

const PREFERRED_PROGRAM: &str = "claude";
const FALLBACK_SHELL: &str = "/bin/sh";
const EXECUTE_BITS: u32 = 0o111;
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

        if is_on_path(PREFERRED_PROGRAM, search_path) {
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
        let program_name = Path::new(&self.program).file_name();

        if program_name == Some(OsStr::new(PREFERRED_PROGRAM)) {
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

fn is_on_path(program: &str, search_path: Option<&OsStr>) -> bool {
    search_path.is_some_and(|paths| {
        std::env::split_paths(paths).any(|folder| is_executable(&folder.join(program)))
    })
}

fn is_executable(candidate: &Path) -> bool {
    std::fs::metadata(candidate).is_ok_and(|metadata| {
        metadata.is_file() && metadata.permissions().mode() & EXECUTE_BITS != 0
    })
}

#[cfg(test)]
mod tests {
    use std::ffi::OsString;

    use super::*;

    fn create_program(folder: &Path, name: &str, mode: u32) {
        let program = folder.join(name);

        std::fs::write(&program, "#!/bin/sh\n").unwrap();
        std::fs::set_permissions(&program, std::fs::Permissions::from_mode(mode)).unwrap();
    }

    #[test]
    fn claude_on_the_path_is_preferred_over_the_shell() {
        let folder = tempfile::tempdir().unwrap();
        let search_path = OsString::from(folder.path());

        create_program(folder.path(), "claude", 0o755);

        let command =
            TerminalCommand::resolve(None, Some(&search_path), Some(OsStr::new("/bin/zsh")));

        assert_eq!(command.describe(), "claude");
    }

    #[test]
    fn a_claude_file_that_cannot_run_falls_back_to_the_user_shell() {
        let folder = tempfile::tempdir().unwrap();
        let search_path = OsString::from(folder.path());

        create_program(folder.path(), "claude", 0o644);

        let command =
            TerminalCommand::resolve(None, Some(&search_path), Some(OsStr::new("/bin/zsh")));

        assert_eq!(command.describe(), "/bin/zsh");
    }

    #[test]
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
}
