use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

#[must_use]
pub fn collect_violations(_source: &ParsedSource) -> Vec<Violation> {
    Vec::new()
}
