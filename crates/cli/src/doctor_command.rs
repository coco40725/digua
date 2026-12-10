use clap::Args;
use digua_core::ui_language::UiLanguage;

use crate::setup_check::SetupCheck;
use crate::setup_probe::SetupProbe;

const DEFAULT_PORT: u16 = 5310;
const HINT_INDENT: &str = "           ";

/// `digua doctor`: check git, .NET SDK, Node, gh, glab, the cache folder, the port and the extractors.
#[derive(Args)]
pub struct DoctorCommand {
    /// Port `digua serve` would listen on.
    #[arg(long, default_value_t = DEFAULT_PORT)]
    port: u16,
}

impl DoctorCommand {
    pub fn run(&self, language: UiLanguage) -> (String, u8) {
        let checks = SetupProbe::new(language, Some(self.port)).run();

        (
            render_setup_report(&checks, language),
            compute_exit_code(&checks),
        )
    }
}

pub fn render_setup_report(checks: &[SetupCheck], language: UiLanguage) -> String {
    let check_lines: Vec<String> = checks
        .iter()
        .map(|check| render_check(check, language))
        .collect();
    let missing_count = checks
        .iter()
        .filter(|check| check.required && !check.passed)
        .count();
    let summary = if missing_count == 0 {
        language.select(
            "Everything digua needs is here.".to_owned(),
            "digua 需要的都有了。".to_owned(),
        )
    } else {
        language.select(
            format!(
                "{missing_count} required item(s) missing; install them and run digua doctor again."
            ),
            format!("缺少 {missing_count} 項必要的東西，裝好之後再跑一次 digua doctor。"),
        )
    };

    format!("{}\n\n{summary}", check_lines.join("\n"))
}

fn render_check(check: &SetupCheck, language: UiLanguage) -> String {
    let label = match (check.passed, check.required) {
        (true, _) => language.select("[ok]", "[正常]"),
        (false, true) => language.select("[missing]", "[缺少]"),
        (false, false) => language.select("[optional]", "[選用]"),
    };
    let found = check
        .found
        .clone()
        .unwrap_or_else(|| language.select("not found", "找不到").to_owned());
    let headline = format!("{label:<10} {}: {found}", check.name);

    match &check.hint {
        Some(hint) => format!("{headline}\n{HINT_INDENT}{hint}"),
        None => headline,
    }
}

fn compute_exit_code(checks: &[SetupCheck]) -> u8 {
    u8::from(checks.iter().any(|check| check.required && !check.passed))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_check(id: &'static str, required: bool, passed: bool) -> SetupCheck {
        SetupCheck {
            id,
            name: id.to_owned(),
            required,
            passed,
            found: passed.then(|| "1.0.0".to_owned()),
            hint: (!passed).then(|| format!("install {id}")),
        }
    }

    #[test]
    fn a_missing_optional_tool_keeps_the_exit_code_at_zero() {
        let checks = [
            create_check("git", true, true),
            create_check("gh", false, false),
        ];

        assert_eq!(compute_exit_code(&checks), 0);
    }

    #[test]
    fn a_missing_required_tool_fails_and_shows_its_fix() {
        let checks = [
            create_check("git", true, true),
            create_check("node", true, false),
        ];
        let report = render_setup_report(&checks, UiLanguage::English);

        assert_eq!(compute_exit_code(&checks), 1);
        assert_eq!(
            report,
            "[ok]       git: 1.0.0\n[missing]  node: not found\n           install node\n\n1 required item(s) missing; install them and run digua doctor again."
        );
    }
}
