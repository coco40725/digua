use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

const CLAUDE_PROGRAM: &str = "claude";
const AGY_PROGRAM: &str = "agy";
const WINDOWS_PROGRAM_EXTENSIONS: [&str; 3] = ["exe", "cmd", "bat"];
const PLUGIN_DIR_FLAG: &str = "--plugin-dir";
const ADD_DIR_FLAG: &str = "--add-dir";

/// 終端機面板裡要跑的程式、參數，與 serve 另外交給它的環境變數。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TerminalCommand {
    pub program: String,
    pub arguments: Vec<String>,
    pub environment: Vec<(String, OsString)>,
}

impl TerminalCommand {
    pub fn parse(command_line: &str) -> Option<Self> {
        let mut words = command_line.split_whitespace().map(str::to_owned);
        let program = words.next()?;

        Some(Self {
            program,
            arguments: words.collect(),
            environment: Vec::new(),
        })
    }

    pub fn build_runtime(
        command_line: &str,
        claude_plugin: Option<&Path>,
        agy_directories: &[PathBuf],
        environment: &[(String, OsString)],
    ) -> Result<Self, String> {
        let mut command = Self::parse(command_line)
            .ok_or_else(|| "the terminal command cannot be empty".to_owned())?;

        if let Some(folder) = claude_plugin {
            command.add_claude_plugin(folder);
        }

        for folder in agy_directories {
            command.add_agy_workspace(folder);
        }

        command.environment = environment.to_vec();

        Ok(command)
    }

    pub fn add_claude_plugin(&mut self, plugin_folder: &Path) {
        if is_named_program(Path::new(&self.program), CLAUDE_PROGRAM) {
            self.arguments.push(PLUGIN_DIR_FLAG.to_owned());
            self.arguments.push(plugin_folder.display().to_string());
        }
    }

    pub fn add_agy_workspace(&mut self, agy_folder: &Path) {
        if is_named_program(Path::new(&self.program), AGY_PROGRAM) {
            self.arguments.push(ADD_DIR_FLAG.to_owned());
            self.arguments.push(agy_folder.display().to_string());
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

fn is_named_program(program: &Path, expected: &str) -> bool {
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

    name == Some(OsStr::new(expected))
}

/// 功能：終端機面板
/// 規則：從面板啟動 Claude Code 或 agy 時，自動帶上 digua 的 skill
#[cfg(test)]
mod agent_skill_flags_tests {
    use super::*;

    /// `claude` 和 `agy` 各自加上自己的參數，`bash` 不加
    #[test]
    fn each_agent_gets_only_its_own_skill_flag() {
        let claude_plugin = Path::new("/cache/digua/serve/7/claude-plugin");
        let agy_dirs = vec![
            PathBuf::from("/cache/digua/serve/7/agy-workspace"),
            PathBuf::from("/cache/digua"),
        ];
        let claude = TerminalCommand::build_runtime(
            "/usr/local/bin/claude --model opus",
            Some(claude_plugin),
            &agy_dirs,
            &[],
        )
        .unwrap();
        let agy =
            TerminalCommand::build_runtime("agy --mode auto", Some(claude_plugin), &agy_dirs, &[])
                .unwrap();
        let shell =
            TerminalCommand::build_runtime("bash -i", Some(claude_plugin), &agy_dirs, &[]).unwrap();

        assert_eq!(
            claude.describe(),
            "/usr/local/bin/claude --model opus --plugin-dir /cache/digua/serve/7/claude-plugin"
        );
        assert_eq!(
            agy.describe(),
            "agy --mode auto --add-dir /cache/digua/serve/7/agy-workspace --add-dir /cache/digua"
        );
        assert_eq!(shell.describe(), "bash -i");
    }

    /// `claude.CMD`、`agy.exe` 也會帶，`claude.sh` 不會
    #[test]
    fn windows_agent_executables_also_get_their_skill_flag() {
        let plugin_folder = Path::new("plugin");
        let agy_folder = Path::new("agy-ws");
        let mut claude = TerminalCommand::parse("claude.CMD").unwrap();
        let mut agy = TerminalCommand::parse("agy.exe").unwrap();
        let mut lookalike = TerminalCommand::parse("claude.sh").unwrap();

        claude.add_claude_plugin(plugin_folder);
        agy.add_agy_workspace(agy_folder);
        lookalike.add_claude_plugin(plugin_folder);

        assert_eq!(claude.describe(), "claude.CMD --plugin-dir plugin");
        assert_eq!(agy.describe(), "agy.exe --add-dir agy-ws");
        assert_eq!(lookalike.describe(), "claude.sh");
    }
}

/// 不是規則：計算細節
#[cfg(test)]
mod calculation_tests {
    use super::*;

    #[test]
    fn parse_splits_program_and_arguments() {
        let command = TerminalCommand::parse("agy  --model gemini").unwrap();

        assert_eq!(command.program, "agy");
        assert_eq!(command.arguments, ["--model", "gemini"]);
        assert!(TerminalCommand::parse("   ").is_none());
    }

    #[test]
    fn build_runtime_attaches_environment_and_rejects_blank_input() {
        let env = vec![("DIGUA_TEST".to_owned(), OsString::from("1"))];
        let command = TerminalCommand::build_runtime(
            "zsh",
            Some(Path::new("plugin")),
            &[PathBuf::from("agy")],
            &env,
        )
        .unwrap();

        assert_eq!(command.describe(), "zsh");
        assert_eq!(command.environment, env);
        assert!(TerminalCommand::build_runtime("   ", None, &[], &env).is_err());
    }
}
