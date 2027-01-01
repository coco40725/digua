use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

const MAX_RECENT_PROJECTS: usize = 12;

/// 起始頁記得的 repo，最近用的排前面，存在使用者設定資料夾的 `projects.json`。
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecentProjects {
    pub projects: Vec<PathBuf>,
}

impl RecentProjects {
    pub fn load(projects_file: &Path) -> Result<Self, String> {
        if !projects_file.exists() {
            return Ok(Self::default());
        }

        let projects_text = std::fs::read_to_string(projects_file)
            .map_err(|error| format!("{} could not be read: {error}", projects_file.display()))?;

        serde_json::from_str(&projects_text).map_err(|error| {
            format!(
                "{} is not a list of projects: {error}",
                projects_file.display()
            )
        })
    }

    pub fn save(&self, projects_file: &Path) -> Result<(), String> {
        let projects_text = serde_json::to_string_pretty(self)
            .map_err(|error| format!("projects could not be serialized: {error}"))?;

        create_parent_folder(projects_file)?;

        std::fs::write(projects_file, projects_text)
            .map_err(|error| format!("{} could not be written: {error}", projects_file.display()))
    }

    pub fn remember(&mut self, project: &Path) {
        self.projects.retain(|known| known != project);
        self.projects.insert(0, project.to_path_buf());
        self.projects.truncate(MAX_RECENT_PROJECTS);
    }
}

fn create_parent_folder(file_path: &Path) -> Result<(), String> {
    let Some(parent_folder) = file_path.parent() else {
        return Ok(());
    };

    std::fs::create_dir_all(parent_folder)
        .map_err(|error| format!("{} could not be created: {error}", parent_folder.display()))
}

/// 功能：加入專案
/// 規則：起始頁記得最近 12 個專案，最近用的排最前面，不重複
#[cfg(test)]
mod recent_projects_tests {
    use super::*;

    /// 清單是 A、B，再用一次 B，順序變成 B、A
    #[test]
    fn remembering_moves_a_project_to_the_front_without_a_duplicate() {
        let mut recent = RecentProjects {
            projects: vec![PathBuf::from("/a"), PathBuf::from("/b")],
        };

        recent.remember(Path::new("/b"));

        assert_eq!(recent.projects, [PathBuf::from("/b"), PathBuf::from("/a")]);
    }

    /// 加第 13 個時，最舊的那個被拿掉
    #[test]
    fn only_the_latest_projects_are_kept() {
        let mut recent = RecentProjects::default();

        for index in 0..=12 {
            recent.remember(&PathBuf::from(format!("/repo-{index}")));
        }

        assert_eq!(recent.projects.len(), 12);
        assert_eq!(recent.projects[0], PathBuf::from("/repo-12"));
        assert!(!recent.projects.contains(&PathBuf::from("/repo-0")));
    }

    /// 第一次用是空清單，存過之後讀得回來
    #[test]
    fn a_missing_file_is_an_empty_list_and_a_saved_one_reads_back() {
        let config = tempfile::tempdir().unwrap();
        let projects_file = config.path().join("digua/projects.json");
        let mut recent = RecentProjects::load(&projects_file).unwrap();

        recent.remember(Path::new("/repo"));
        recent.save(&projects_file).unwrap();

        assert_eq!(RecentProjects::load(&projects_file).unwrap(), recent);
    }
}
