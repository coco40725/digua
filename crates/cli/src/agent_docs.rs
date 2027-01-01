use std::path::{Path, PathBuf};

use serde_json::json;

pub const AGENT_GUIDE: &str = include_str!("../../../docs/agent-guide.md");
pub const SKILL_TEXT: &str = include_str!("../../../skills/digua/SKILL.md");

const SKILL_NAME: &str = "digua";
const SKILL_FILE: &str = "SKILL.md";
const PLUGIN_MANIFEST_FOLDER: &str = ".claude-plugin";
const PLUGIN_MANIFEST_FILE: &str = "plugin.json";
const AGENTS_FOLDER: &str = ".agents";
const SKILLS_FOLDER: &str = "skills";

pub fn write_skill(skills_folder: &Path) -> Result<PathBuf, String> {
    let skill_path = skills_folder.join(SKILL_NAME).join(SKILL_FILE);

    write_file(&skill_path, SKILL_TEXT)?;

    Ok(skill_path)
}

pub fn write_claude_plugin(plugin_folder: &Path) -> Result<(), String> {
    let manifest = json!({
        "name": SKILL_NAME,
        "version": env!("CARGO_PKG_VERSION"),
        "description": "How to answer architecture and merge request questions with the digua command",
    });
    let manifest_text = serde_json::to_string_pretty(&manifest)
        .map_err(|error| format!("the plugin manifest could not be serialized: {error}"))?;
    let manifest_path = plugin_folder
        .join(PLUGIN_MANIFEST_FOLDER)
        .join(PLUGIN_MANIFEST_FILE);

    write_file(&manifest_path, &manifest_text)?;

    write_skill(&plugin_folder.join(SKILLS_FOLDER)).map(|_| ())
}

pub fn write_agy_skill_dir(workspace_folder: &Path) -> Result<(), String> {
    write_skill(&workspace_folder.join(AGENTS_FOLDER).join(SKILLS_FOLDER)).map(|_| ())
}

fn write_file(path: &Path, text: &str) -> Result<(), String> {
    let describe_failure =
        |error: std::io::Error| format!("{} could not be written: {error}", path.display());

    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder).map_err(describe_failure)?;
    }

    std::fs::write(path, text).map_err(describe_failure)
}

/// 功能：安裝 agent skill
/// 規則：skill 教 agent 用 `digua guide` 查怎麼用
#[cfg(test)]
mod skill_guide_tests {
    use super::*;

    /// skill 叫 `digua`，內容提到 `digua guide`
    #[test]
    fn the_skill_names_itself_and_points_to_the_guide() {
        assert!(SKILL_TEXT.starts_with("---\nname: digua\n"));
        assert!(SKILL_TEXT.contains("digua guide"));
    }

    /// 給 Claude Code 的外掛裡，帶的是同一份 skill
    #[test]
    fn the_plugin_holds_a_manifest_and_the_skill() {
        let plugin_folder = tempfile::tempdir().unwrap();

        write_claude_plugin(plugin_folder.path()).unwrap();

        let manifest_text =
            std::fs::read_to_string(plugin_folder.path().join(".claude-plugin/plugin.json"))
                .unwrap();
        let manifest: serde_json::Value = serde_json::from_str(&manifest_text).unwrap();
        let skill_text =
            std::fs::read_to_string(plugin_folder.path().join("skills/digua/SKILL.md")).unwrap();

        assert_eq!(manifest["name"], "digua");
        assert_eq!(skill_text, SKILL_TEXT);
    }
}
