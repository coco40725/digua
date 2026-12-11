use std::ffi::OsString;
use std::path::PathBuf;

use clap::Subcommand;

use crate::agent_docs::{SKILL_TEXT, write_skill};
use crate::user_dirs::UserDirs;

const CLAUDE_CONFIG_VARIABLE: &str = "CLAUDE_CONFIG_DIR";
const CLAUDE_FOLDER: &str = ".claude";
const SKILLS_FOLDER: &str = "skills";

/// `digua skill`: the Claude Code skill that teaches an agent the digua commands.
#[derive(Subcommand)]
pub enum SkillCommand {
    /// Print the skill.
    Show,
    /// Write the skill to <dir>/digua/SKILL.md; <dir> defaults to the skills folder of your Claude Code config.
    Install {
        /// A skills folder, e.g. .claude/skills in a project.
        #[arg(long)]
        dir: Option<PathBuf>,
    },
}

impl SkillCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        match self {
            Self::Show => Ok((SKILL_TEXT.trim_end().to_owned(), 0)),
            Self::Install { dir } => {
                let skills_folder = match dir {
                    Some(folder) => folder.clone(),
                    None => resolve_skills_folder(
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
    claude_config: Option<OsString>,
    home: Option<OsString>,
) -> Result<PathBuf, String> {
    let config_folder = claude_config
        .map(PathBuf::from)
        .filter(|folder| folder.is_absolute());
    let home_folder = home
        .map(PathBuf::from)
        .filter(|folder| folder.is_absolute())
        .map(|folder| folder.join(CLAUDE_FOLDER));

    config_folder
        .or(home_folder)
        .map(|folder| folder.join(SKILLS_FOLDER))
        .ok_or_else(|| "set HOME or CLAUDE_CONFIG_DIR, or pass --dir".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_paths::{create_absolute_path, create_absolute_variable};

    #[test]
    fn the_claude_config_folder_wins_over_home() {
        assert_eq!(
            resolve_skills_folder(
                Some(create_absolute_variable("claude")),
                Some(create_absolute_variable("home/coco"))
            ),
            Ok(create_absolute_path("claude/skills"))
        );
        assert_eq!(
            resolve_skills_folder(None, Some(create_absolute_variable("home/coco"))),
            Ok(create_absolute_path("home/coco/.claude/skills"))
        );
    }

    #[test]
    fn without_any_folder_it_asks_for_dir() {
        assert!(resolve_skills_folder(Some("relative".into()), None).is_err());
    }
}
