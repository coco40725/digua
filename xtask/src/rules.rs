pub mod blank_line_steps;
pub mod call_nesting;
pub mod closure_nesting;
pub mod comments;
pub mod file_shape;
pub mod function_naming;
pub mod import_direction;
pub mod statement_count;
pub mod test_specs;

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let rule_checks: [fn(&ParsedSource) -> Vec<Violation>; 8] = [
        comments::collect_violations,
        statement_count::collect_violations,
        blank_line_steps::collect_violations,
        call_nesting::collect_violations,
        closure_nesting::collect_violations,
        function_naming::collect_violations,
        file_shape::collect_violations,
        import_direction::collect_violations,
    ];

    rule_checks
        .iter()
        .flat_map(|rule_check| rule_check(source))
        .collect()
}
