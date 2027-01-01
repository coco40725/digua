use std::ffi::OsString;
use std::process::{Command, Stdio};

const NO_OPEN_VARIABLE: &str = "DIGUA_NO_OPEN";
const CI_VARIABLE: &str = "CI";
const DISPLAY_VARIABLES: [&str; 2] = ["DISPLAY", "WAYLAND_DISPLAY"];

/// `digua serve` 開好之後怎麼打開瀏覽器：什麼情況不開，開的話交給哪支系統程式。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BrowserLaunch {
    pub requested: bool,
    pub is_interactive: bool,
    pub needs_display: bool,
}

impl BrowserLaunch {
    pub fn is_wanted(self, read_variable: &dyn Fn(&str) -> Option<OsString>) -> bool {
        let is_set = |name: &str| read_variable(name).is_some_and(|value| !value.is_empty());
        let has_display = !self.needs_display || DISPLAY_VARIABLES.iter().any(|name| is_set(name));

        self.requested
            && self.is_interactive
            && has_display
            && !is_set(NO_OPEN_VARIABLE)
            && !is_set(CI_VARIABLE)
    }

    pub fn open(url: &str) -> Result<(), String> {
        let (program, leading_arguments) = list_opener();
        let mut opener = Command::new(program)
            .args(leading_arguments)
            .arg(url)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|error| format!("{program} could not start: {error}"))?;

        std::thread::spawn(move || opener.wait());

        Ok(())
    }
}

#[cfg(target_os = "macos")]
fn list_opener() -> (&'static str, &'static [&'static str]) {
    ("open", &[])
}

#[cfg(windows)]
fn list_opener() -> (&'static str, &'static [&'static str]) {
    ("cmd", &["/d", "/c", "start", ""])
}

#[cfg(not(any(target_os = "macos", windows)))]
fn list_opener() -> (&'static str, &'static [&'static str]) {
    ("xdg-open", &[])
}

/// 功能：打開報告
/// 規則：digua serve 啟動後，人在桌面操作時自動開瀏覽器，其他情況不開
#[cfg(test)]
mod browser_launch_tests {
    use super::*;

    const INTERACTIVE_DESKTOP: BrowserLaunch = BrowserLaunch {
        requested: true,
        is_interactive: true,
        needs_display: true,
    };

    /// 在有桌面的終端機執行，會開瀏覽器
    #[test]
    fn a_person_at_a_desktop_gets_the_browser() {
        assert!(INTERACTIVE_DESKTOP.is_wanted(&create_reader(&[("DISPLAY", ":0")])));
    }

    /// 加了不開瀏覽器的參數、設了 `DIGUA_NO_OPEN`、在 CI 裡、輸出接到別的程式，這四種都不開
    #[test]
    fn the_flag_the_variable_ci_and_a_pipe_each_keep_it_closed() {
        let display = ("DISPLAY", ":0");
        let declined = BrowserLaunch {
            requested: false,
            ..INTERACTIVE_DESKTOP
        };
        let piped = BrowserLaunch {
            is_interactive: false,
            ..INTERACTIVE_DESKTOP
        };

        assert!(!declined.is_wanted(&create_reader(&[display])));
        assert!(!piped.is_wanted(&create_reader(&[display])));
        assert!(!INTERACTIVE_DESKTOP.is_wanted(&create_reader(&[display, ("DIGUA_NO_OPEN", "1")])));
        assert!(!INTERACTIVE_DESKTOP.is_wanted(&create_reader(&[display, ("CI", "true")])));
        assert!(INTERACTIVE_DESKTOP.is_wanted(&create_reader(&[display, ("DIGUA_NO_OPEN", "")])));
    }

    /// Linux 沒有桌面就不開；不需要桌面設定的系統照開
    #[test]
    fn without_a_display_only_systems_that_need_none_open_it() {
        let windowless = BrowserLaunch {
            needs_display: false,
            ..INTERACTIVE_DESKTOP
        };

        assert!(!INTERACTIVE_DESKTOP.is_wanted(&create_reader(&[])));
        assert!(INTERACTIVE_DESKTOP.is_wanted(&create_reader(&[("WAYLAND_DISPLAY", "wayland-0")])));
        assert!(windowless.is_wanted(&create_reader(&[])));
    }

    fn create_reader(variables: &[(&str, &str)]) -> impl Fn(&str) -> Option<OsString> {
        let owned: Vec<(String, OsString)> = variables
            .iter()
            .map(|(name, value)| ((*name).to_owned(), OsString::from(value)))
            .collect();

        move |wanted| {
            owned
                .iter()
                .find(|(name, _)| name == wanted)
                .map(|(_, value)| value.clone())
        }
    }
}
