pub mod comments;

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let rule_checks: [fn(&ParsedSource) -> Vec<Violation>; 1] = [comments::collect_violations];

    rule_checks
        .iter()
        .flat_map(|rule_check| rule_check(source))
        .collect()
}
