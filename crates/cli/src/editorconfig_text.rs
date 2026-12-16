use digua_core::view::architecture::RuleSeverity;

const DIAGNOSTIC_PREFIX: &str = "dotnet_diagnostic.";
const SEVERITY_SUFFIX: &str = ".severity";
const WHOLE_PROJECT_SECTIONS: [&str; 5] = ["*", "*.cs", "*.{cs,vb}", "*.{vb,cs}", "*.{cs}"];
const COMMENT_MARKERS: [char; 2] = ['#', ';'];

pub fn list_diagnostic_settings(text: &str) -> Vec<(String, RuleSeverity, Vec<String>)> {
    let mut section_files: Vec<String> = Vec::new();
    let mut settings = Vec::new();

    for line in text.lines().map(strip_comment) {
        if let Some(section) = line
            .strip_prefix('[')
            .and_then(|rest| rest.strip_suffix(']'))
        {
            section_files = list_section_files(section);

            continue;
        }

        if let Some((rule, severity)) = parse_diagnostic(line) {
            settings.push((rule, severity, section_files.clone()));
        }
    }

    settings
}

pub fn strip_comment(line: &str) -> &str {
    let trimmed = line.trim();

    if trimmed.starts_with(COMMENT_MARKERS) {
        return "";
    }

    trimmed
}

fn list_section_files(section: &str) -> Vec<String> {
    if WHOLE_PROJECT_SECTIONS.contains(&section) {
        return Vec::new();
    }

    vec![section.to_owned()]
}

fn parse_diagnostic(line: &str) -> Option<(String, RuleSeverity)> {
    let (key, value) = line.split_once('=')?;
    let rule = key
        .trim()
        .strip_prefix(DIAGNOSTIC_PREFIX)?
        .strip_suffix(SEVERITY_SUFFIX)?;

    Some((rule.to_owned(), parse_severity(value.trim())))
}

fn parse_severity(value: &str) -> RuleSeverity {
    match value {
        "error" => RuleSeverity::Error,
        "warning" => RuleSeverity::Warn,
        _ => RuleSeverity::Off,
    }
}
