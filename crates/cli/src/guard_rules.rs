const MAX_RULES: usize = 16;
const MAX_UNITS: usize = 40;
const FRAMEWORK_ESLINT_RULES: &[(&str, &str)] = &[
    ("react-hooks", "react-hooks"),
    ("no-restricted-syntax", "no-restricted-syntax"),
    ("eslint-plugin-vue", "eslint-plugin-vue"),
    ("plugin:vue", "plugin:vue"),
    ("vue/max-template-depth", "vue/max-template-depth"),
    (
        "sonarjs/cognitive-complexity",
        "sonarjs/cognitive-complexity",
    ),
    ("max-depth", "max-depth"),
    ("max-lines", "max-lines"),
];
const BOUNDARY_ESLINT_RULES: &[&str] = &["boundaries/", "no-restricted-imports"];
const ROSLYN_ANALYZERS: &[&str] = &[
    "BannedApiAnalyzers",
    "SonarAnalyzer",
    "Meziantou.Analyzer",
    "Roslynator",
];

pub fn parse_depcruise_rules(text: &str) -> (Vec<String>, Vec<String>) {
    let mut rules = Vec::new();
    let mut units = Vec::new();

    for line in text.lines() {
        let trimmed = line.trim();

        if let Some((summary, layer_names)) = parse_only_below_line(trimmed) {
            push_unique(&mut rules, summary, MAX_RULES);
            extend_units(&mut units, layer_names);
        } else if let Some(summary) = parse_forbid_line(trimmed) {
            push_unique(&mut rules, summary, MAX_RULES);
        }

        collect_src_folder_units(trimmed, &mut units);
    }

    if rules.is_empty() {
        collect_named_rules(text, &mut rules);
    }

    (rules, units)
}

pub fn parse_module_layers_rules(text: &str) -> (Vec<String>, Vec<String>) {
    let mut rules = Vec::new();
    let mut units = Vec::new();

    for section in text.split("CrateLayers").skip(1) {
        if let Some((summary, layer_names)) = format_crate_layers_section(section) {
            push_unique(&mut rules, summary, MAX_RULES);
            extend_units(&mut units, layer_names);
        }
    }

    (rules, units)
}

pub fn parse_architecture_yaml_rules(text: &str) -> (Vec<String>, Vec<String>) {
    let mut rules = Vec::new();
    let mut units = Vec::new();

    for line in text.lines() {
        let trimmed = line.trim();

        if trimmed.starts_with("backend:") || trimmed.starts_with("frontend:") {
            push_unique(&mut rules, trimmed.to_owned(), MAX_RULES);
            extend_units(&mut units, parse_inline_yaml_list(trimmed));
        }
    }

    (rules, units)
}

pub fn parse_eslint_boundary_rules(text: &str) -> Vec<String> {
    BOUNDARY_ESLINT_RULES
        .iter()
        .filter(|rule| text.contains(**rule))
        .map(|rule| (*rule).to_owned())
        .collect()
}

pub fn parse_eslint_framework_rules(text: &str) -> Vec<String> {
    FRAMEWORK_ESLINT_RULES
        .iter()
        .filter(|(needle, _)| text.contains(*needle))
        .map(|(_, label)| (*label).to_owned())
        .collect()
}

pub fn parse_roslyn_analyzers(text: &str) -> Vec<String> {
    ROSLYN_ANALYZERS
        .iter()
        .filter(|analyzer| text.contains(**analyzer))
        .map(|analyzer| (*analyzer).to_owned())
        .collect()
}

pub fn parse_csproj_references(text: &str) -> Vec<String> {
    let mut units = Vec::new();

    for line in text.lines() {
        if !line.contains("ProjectReference") {
            continue;
        }

        if let Some(project_name) = extract_csproj_name(line) {
            push_unique(&mut units, project_name, MAX_UNITS);
        }
    }

    units
}

pub fn parse_test_rules(text: &str) -> (Vec<String>, Vec<String>) {
    let mut rules = Vec::new();
    let mut units = Vec::new();

    collect_named_rules(text, &mut rules);
    collect_csharp_arch_rules(text, &mut rules, &mut units);

    if rules.is_empty() {
        collect_test_titles(text, &mut rules);
    }

    (rules, units)
}

fn parse_only_below_line(trimmed: &str) -> Option<(String, Vec<String>)> {
    let rest = trimmed.strip_prefix("onlyBelow(")?;
    let (layer, after_layer) = extract_quoted(rest)?;
    let list_start = after_layer.find('[')?;
    let list_end = after_layer[list_start..].find(']')?;
    let allowed = list_quoted(&after_layer[list_start..list_start + list_end]);
    let mut layer_names = vec![layer.clone()];

    layer_names.extend(allowed.iter().cloned());

    let summary = if allowed.is_empty() {
        format!("{layer}: 不可相依其他內部層")
    } else {
        format!("{layer} → 僅可相依 {}", allowed.join(", "))
    };

    Some((summary, layer_names))
}

fn parse_forbid_line(trimmed: &str) -> Option<String> {
    let rest = trimmed.strip_prefix("forbid(")?;
    let (name, after_name) = extract_quoted(rest)?;
    let (comment, _) = extract_quoted(after_name).unwrap_or((String::new(), ""));

    if comment.is_empty() {
        return Some(name);
    }

    Some(format!("{name}: {comment}"))
}

fn collect_src_folder_units(trimmed: &str, units: &mut Vec<String>) {
    let Some((_, rest)) = trimmed.split_once("^src/") else {
        return;
    };
    let segment = rest.split('/').next().unwrap_or("");

    for candidate in segment.trim_matches(['(', ')']).split('|') {
        let clean = candidate.trim();

        if !clean.is_empty()
            && clean
                .chars()
                .all(|ch| ch.is_ascii_alphanumeric() || ch == '-')
        {
            push_unique(units, clean.to_owned(), MAX_UNITS);
        }
    }
}

fn format_crate_layers_section(section: &str) -> Option<(String, Vec<String>)> {
    let root_start = section.find("source_root:")?;
    let (source_root, rest) = extract_quoted(&section[root_start..])?;
    let layers_start = rest.find("layers:")?;
    let (groups, all_names) = collect_layer_groups(&rest[layers_start..]);

    if groups.is_empty() {
        return None;
    }

    Some((format!("{source_root} ({})", groups.join(" → ")), all_names))
}

fn collect_layer_groups(layers_body: &str) -> (Vec<String>, Vec<String>) {
    let mut groups = Vec::new();
    let mut all_names = Vec::new();

    for chunk in layers_body.split("&[").skip(2) {
        let Some(end) = chunk.find(']') else {
            continue;
        };
        let names = list_quoted(&chunk[..end]);

        if !names.is_empty() {
            groups.push(format_layer_group(&names));
            all_names.extend(names);
        }
    }

    (groups, all_names)
}

fn format_layer_group(names: &[String]) -> String {
    if names.len() <= 3 {
        return names.join(", ");
    }

    format!("{}, {} 等 {} 個", names[0], names[1], names.len())
}

fn parse_inline_yaml_list(trimmed: &str) -> Vec<String> {
    let Some(start) = trimmed.find('[') else {
        return Vec::new();
    };
    let Some(end) = trimmed[start..].find(']') else {
        return Vec::new();
    };

    trimmed[start + 1..start + end]
        .split(',')
        .map(|entry| entry.trim().trim_matches(['\'', '"']).to_owned())
        .filter(|entry| !entry.is_empty())
        .collect()
}

fn extract_csproj_name(line: &str) -> Option<String> {
    let (_, after_include) = line.split_once("Include=")?;
    let (path, _) = extract_quoted(after_include)?;
    let file_name = path.rsplit(['/', '\\']).next()?;

    file_name.strip_suffix(".csproj").map(str::to_owned)
}

fn collect_named_rules(text: &str, rules: &mut Vec<String>) {
    for line in text.lines() {
        let Some((_, rest)) = line.split_once("name:") else {
            continue;
        };

        if let Some((name, _)) = extract_quoted(rest) {
            push_unique(rules, name, MAX_RULES);
        }
    }
}

fn collect_csharp_arch_rules(text: &str, rules: &mut Vec<String>, units: &mut Vec<String>) {
    for line in text.lines() {
        let trimmed = line.trim();

        if trimmed.contains("InNamespace(") || trimmed.contains("HaveDependencyOn(") {
            push_unique(rules, trimmed.to_owned(), MAX_RULES);
            extend_units(units, list_quoted(trimmed));
        } else if let Some(method_name) = parse_csharp_test_method(trimmed) {
            push_unique(rules, method_name, MAX_RULES);
        }
    }
}

fn parse_csharp_test_method(trimmed: &str) -> Option<String> {
    let rest = trimmed.strip_prefix("public void ")?;
    let name = rest.split('(').next()?.trim();

    (!name.is_empty()).then(|| name.to_owned())
}

fn collect_test_titles(text: &str, rules: &mut Vec<String>) {
    for line in text.lines() {
        let trimmed = line.trim();
        let rest = trimmed
            .strip_prefix("describe(")
            .or_else(|| trimmed.strip_prefix("it("))
            .or_else(|| trimmed.strip_prefix("test("));

        if let Some((title, _)) = rest.and_then(extract_quoted) {
            push_unique(rules, title, MAX_RULES);
        }
    }
}

fn extract_quoted(text: &str) -> Option<(String, &str)> {
    let quote_index = text.find(['\'', '"'])?;
    let quote = text.as_bytes()[quote_index] as char;
    let body = &text[quote_index + 1..];
    let end_index = body.find(quote)?;

    Some((body[..end_index].to_owned(), &body[end_index + 1..]))
}

fn list_quoted(text: &str) -> Vec<String> {
    let mut values = Vec::new();
    let mut cursor = text;

    while let Some((value, rest)) = extract_quoted(cursor) {
        values.push(value);
        cursor = rest;
    }

    values
}

fn extend_units(units: &mut Vec<String>, entries: Vec<String>) {
    for entry in entries {
        push_unique(units, entry, MAX_UNITS);
    }
}

fn push_unique(entries: &mut Vec<String>, entry: String, limit: usize) {
    if entries.len() < limit && !entry.is_empty() && !entries.contains(&entry) {
        entries.push(entry);
    }
}
