mod github;
mod gitlab;
mod http;

use std::path::Path;

use clap::ValueEnum;
use digua_core::comment::compose_comment;

const GITLAB_MAX_COMMENT_LENGTH: usize = 1_000_000;
const GITHUB_MAX_COMMENT_LENGTH: usize = 65_536;

/// 要把報告貼到哪個平台的 MR／PR。
#[derive(Debug, Clone, Copy, ValueEnum)]
pub enum Forge {
    Gitlab,
    Github,
}

impl Forge {
    pub fn publish_report(
        self,
        report_directory: &Path,
        artifact_url: Option<&str>,
    ) -> Result<String, String> {
        let summary_path = report_directory.join("summary.md");
        let summary = std::fs::read_to_string(&summary_path)
            .map_err(|error| format!("{} could not be read: {error}", summary_path.display()))?;
        let comment = compose_comment(&summary, artifact_url, self.max_comment_length());

        match self {
            Self::Gitlab => gitlab::publish_comment(&comment),
            Self::Github => github::publish_comment(&comment),
        }
    }

    fn max_comment_length(self) -> usize {
        match self {
            Self::Gitlab => GITLAB_MAX_COMMENT_LENGTH,
            Self::Github => GITHUB_MAX_COMMENT_LENGTH,
        }
    }
}
