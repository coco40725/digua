use clap::Args;
use digua_core::ui_language::UiLanguage;

use crate::setup_check::SetupCheck;
use crate::setup_probe::SetupProbe;

const DEFAULT_PORT: u16 = 5310;
const DETAIL_INDENT: &str = "  ";

/// `digua doctor`: list what this computer has for git, .NET SDK, Node, gh, glab, the cache folder, the port and the extractors.
#[derive(Args)]
pub struct DoctorCommand {
    /// Port `digua serve` would listen on.
    #[arg(long, default_value_t = DEFAULT_PORT)]
    port: u16,
}

impl DoctorCommand {
    pub fn run(&self, language: UiLanguage) -> String {
        let checks = SetupProbe::new(language, Some(self.port)).run();

        render_setup_report(&checks, language)
    }
}

pub fn render_setup_report(checks: &[SetupCheck], language: UiLanguage) -> String {
    let check_blocks: Vec<String> = checks
        .iter()
        .map(|check| render_check(check, language))
        .collect();

    check_blocks.join("\n")
}

fn render_check(check: &SetupCheck, language: UiLanguage) -> String {
    let found = check
        .found
        .clone()
        .unwrap_or_else(|| language.select("not found", "找不到").to_owned());
    let separator = language.select(": ", "：");
    let headline = format!("{}{separator}{found}", check.name);
    let details = [Some(&check.purpose), check.hint.as_ref()];
    let detail_lines: Vec<String> = details
        .into_iter()
        .flatten()
        .map(|detail| format!("{DETAIL_INDENT}{detail}"))
        .collect();

    format!("{headline}\n{}", detail_lines.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_check(id: &'static str, found: Option<&str>) -> SetupCheck {
        SetupCheck {
            id,
            name: id.to_owned(),
            available: found.is_some(),
            found: found.map(str::to_owned),
            purpose: format!("{id} is used for this."),
            hint: found.is_none().then(|| format!("Install {id}.")),
        }
    }

    #[test]
    fn each_item_lists_what_was_found_and_only_a_missing_one_gets_the_install_hint() {
        let checks = [
            create_check("git", Some("git version 2.43.0")),
            create_check("node", None),
        ];

        let report = render_setup_report(&checks, UiLanguage::English);

        assert_eq!(
            report,
            "git: git version 2.43.0\n  git is used for this.\nnode: not found\n  node is used for this.\n  Install node."
        );
    }
}
