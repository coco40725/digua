use ra_ap_syntax::ast::{self, HasModuleItem, HasName, HasVisibility};

use crate::parsed_source::ParsedSource;
use crate::source_kind::SourceKind;
use crate::violation::Violation;

const RULE: &str = "file_shape";
const MAX_PRODUCTION_LINES: usize = 400;
const MODULE_ROOTS: [&str; 3] = ["lib", "main", "mod"];

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let public_type_names = collect_public_type_names(source);
    let mut violations: Vec<Violation> = Vec::new();

    if public_type_names.len() > 1 {
        let message = format!(
            "一個檔只放一個公開型別，這裡有 {}：{}",
            public_type_names.len(),
            public_type_names.join("、")
        );

        violations.push(Violation::new(RULE, 1, message));
    }

    violations.extend(report_file_name(source, &public_type_names));
    violations.extend(report_line_count(source));

    violations
}

fn collect_public_type_names(source: &ParsedSource) -> Vec<String> {
    source
        .file
        .items()
        .filter_map(|item| match item {
            ast::Item::Struct(declaration) => {
                describe_public_name(declaration.visibility(), declaration.name())
            }
            ast::Item::Enum(declaration) => {
                describe_public_name(declaration.visibility(), declaration.name())
            }
            ast::Item::Trait(declaration) => {
                describe_public_name(declaration.visibility(), declaration.name())
            }
            _ => None,
        })
        .collect()
}

fn describe_public_name(
    visibility: Option<ast::Visibility>,
    name: Option<ast::Name>,
) -> Option<String> {
    visibility?;

    Some(name?.text().to_string())
}

fn report_file_name(source: &ParsedSource, public_type_names: &[String]) -> Option<Violation> {
    let [type_name] = public_type_names else {
        return None;
    };
    let file_stem = source
        .relative_path
        .rsplit('/')
        .next()?
        .trim_end_matches(".rs");
    let expected_stem = convert_to_snake_case(type_name);

    if MODULE_ROOTS.contains(&file_stem) || file_stem == expected_stem {
        return None;
    }

    let message = format!("檔名要跟公開型別一樣，應該是 {expected_stem}.rs");

    Some(Violation::new(RULE, 1, message))
}

fn report_line_count(source: &ParsedSource) -> Option<Violation> {
    let line_count = source
        .text
        .lines()
        .filter(|line| !line.trim().is_empty())
        .count();

    if source.kind == SourceKind::Test || line_count <= MAX_PRODUCTION_LINES {
        return None;
    }

    let message = format!(
        "一個檔最多 {MAX_PRODUCTION_LINES} 行（不算空行），這裡有 {line_count} 行；照職責拆開"
    );

    Some(Violation::new(RULE, 1, message))
}

fn convert_to_snake_case(type_name: &str) -> String {
    let mut snake_case = String::new();

    for (position, character) in type_name.chars().enumerate() {
        if character.is_uppercase() && position > 0 {
            snake_case.push('_');
        }

        snake_case.extend(character.to_lowercase());
    }

    snake_case
}
