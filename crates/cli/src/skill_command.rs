use std::ffi::OsString;
use std::path::{Path, PathBuf};

use clap::Subcommand;

use crate::agent_docs::{SKILL_TEXT, write_skill};
use crate::user_dirs::UserDirs;

const CLAUDE_CONFIG_VARIABLE: &str = "CLAUDE_CONFIG_DIR";
const SKILLS_FOLDER: &str = "skills";
const KNOWN_AGENTS: [&str; 3] = ["agy", "claude", "agents"];

/// `digua skill`: the agent skill (`SKILL.md`) that teaches agy or claude the digua commands.
#[derive(Subcommand)]
pub enum SkillCommand {
    /// Print the skill.
    Show,
    /// Write the skill to <dir>/digua/SKILL.md; defaults to ~/.agents/skills or the folder for --agent.
    Install {
        /// A skills folder, e.g. .agents/skills, ~/.gemini/config/skills or ~/.claude/skills.
        #[arg(long)]
        dir: Option<PathBuf>,
        /// Target agent skills folder (agy, claude, agents).
        #[arg(long, value_parser = KNOWN_AGENTS, conflicts_with = "dir")]
        agent: Option<String>,
    },
}

impl SkillCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        match self {
            Self::Show => Ok((SKILL_TEXT.trim_end().to_owned(), 0)),
            Self::Install { dir, agent } => {
                let skills_folder = match dir {
                    Some(folder) => folder.clone(),
                    None => resolve_skills_folder(
                        agent.as_deref().unwrap_or("agents"),
                        std::env::var_os(CLAUDE_CONFIG_VARIABLE),
                        UserDirs::load_home(),
                    )?,
                };
                let skill_path = write_skill(&skills_folder)?;

                Ok((skill_path.display().to_string(), 0))
            }
        }
    }
}

fn resolve_skills_folder(
    agent: &str,
    claude_config: Option<OsString>,
    home: Option<OsString>,
) -> Result<PathBuf, String> {
    let config_override = if agent == "claude" {
        parse_absolute_folder(claude_config)
    } else {
        None
    };
    let home_folder =
        parse_absolute_folder(home).map(|folder| resolve_agent_folder(&folder, agent));

    config_override
        .or(home_folder)
        .map(|folder| folder.join(SKILLS_FOLDER))
        .ok_or_else(|| "set HOME, or pass --dir".to_owned())
}

fn parse_absolute_folder(value: Option<OsString>) -> Option<PathBuf> {
    value
        .map(PathBuf::from)
        .filter(|folder| folder.is_absolute())
}

fn resolve_agent_folder(home: &Path, agent: &str) -> PathBuf {
    match agent {
        "agy" => home.join(".gemini").join("config"),
        "claude" => home.join(".claude"),
        _ => home.join(".agents"),
    }
}

/// 功能：安裝 agent skill
/// 規則：skill 裝到各個 agent 自己的資料夾
#[cfg(test)]
mod skill_folders_tests {
    use super::*;
    use crate::test_paths::{create_absolute_path, create_absolute_variable};

    /// agy 裝到 `~/.gemini/config/skills`，Claude 裝到 `~/.claude/skills`，其他裝到 `~/.agents/skills`
    #[test]
    fn each_agent_resolves_to_its_own_skills_folder() {
        let home = Some(create_absolute_variable("home/coco"));

        assert_eq!(
            resolve_skills_folder("agy", None, home.clone()),
            Ok(create_absolute_path("home/coco/.gemini/config/skills"))
        );
        assert_eq!(
            resolve_skills_folder("claude", None, home.clone()),
            Ok(create_absolute_path("home/coco/.claude/skills"))
        );
        assert_eq!(
            resolve_skills_folder("agents", None, home),
            Ok(create_absolute_path("home/coco/.agents/skills"))
        );
    }

    /// 用環境變數改過 Claude 的設定資料夾，就裝到那裡
    #[test]
    fn claude_config_environment_variable_wins_over_home() {
        let home = Some(create_absolute_variable("home/coco"));

        assert_eq!(
            resolve_skills_folder(
                "claude",
                Some(create_absolute_variable("custom-claude")),
                home,
            ),
            Ok(create_absolute_path("custom-claude/skills"))
        );
    }

    /// 家目錄設成相對路徑，找不到能裝的地方，就報錯
    #[test]
    fn without_any_folder_it_asks_for_dir() {
        assert!(resolve_skills_folder("agy", None, Some("relative".into())).is_err());
    }
}
