/// 畫面與終端機訊息用的語言：英文或繁體中文。
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum UiLanguage {
    #[default]
    English,
    Chinese,
}

const LOCALE_COOKIE: &str = "digua.locale";

impl UiLanguage {
    #[must_use]
    pub fn parse_headers(cookie: Option<&str>, accept_language: Option<&str>) -> Self {
        let chosen = cookie.and_then(find_cookie_locale);

        Self::parse_locale(chosen.or(accept_language))
    }

    #[must_use]
    pub fn parse_locale_variables(locale_variables: &[Option<&str>]) -> Self {
        let chosen = locale_variables
            .iter()
            .flatten()
            .find(|locale| !locale.trim().is_empty());

        Self::parse_locale(chosen.copied())
    }

    fn parse_locale(locale: Option<&str>) -> Self {
        match locale {
            Some(chosen) if chosen.trim().to_ascii_lowercase().starts_with("zh") => Self::Chinese,
            _ => Self::English,
        }
    }

    #[must_use]
    pub fn select<Text>(self, english: Text, chinese: Text) -> Text {
        match self {
            Self::English => english,
            Self::Chinese => chinese,
        }
    }
}

fn find_cookie_locale(cookie: &str) -> Option<&str> {
    cookie
        .split(';')
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(name, _)| *name == LOCALE_COOKIE)
        .map(|(_, locale)| locale)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_cookie_the_page_set_wins_over_the_browser_language() {
        let language =
            UiLanguage::parse_headers(Some("theme=dark; digua.locale=en"), Some("zh-TW,zh;q=0.9"));

        assert_eq!(language, UiLanguage::English);
    }

    #[test]
    fn without_a_cookie_a_chinese_browser_gets_chinese_and_any_other_gets_english() {
        assert_eq!(
            UiLanguage::parse_headers(None, Some("zh-CN,en;q=0.8")),
            UiLanguage::Chinese
        );
        assert_eq!(
            UiLanguage::parse_headers(Some("other=1"), Some("fr-FR")),
            UiLanguage::English
        );
        assert_eq!(UiLanguage::parse_headers(None, None), UiLanguage::English);
    }

    #[test]
    fn a_chinese_cookie_picks_the_chinese_text() {
        let language = UiLanguage::parse_headers(Some("digua.locale=zh-TW"), None);

        assert_eq!(language.select("hi".to_owned(), "嗨".to_owned()), "嗨");
    }

    #[test]
    fn the_first_locale_variable_that_is_set_decides_the_terminal_language() {
        assert_eq!(
            UiLanguage::parse_locale_variables(&[None, Some(""), Some("zh_TW.UTF-8")]),
            UiLanguage::Chinese
        );
        assert_eq!(
            UiLanguage::parse_locale_variables(&[Some("C.UTF-8"), None, Some("zh_TW.UTF-8")]),
            UiLanguage::English
        );
        assert_eq!(
            UiLanguage::parse_locale_variables(&[None, None]),
            UiLanguage::English
        );
    }
}
