use std::path::Path;
use std::process::Output;

use crate::fixtures::sample_report::run_digua;

pub fn run_query(report_directory: &Path, arguments: &[&str]) -> Result<Output, String> {
    let query_arguments: Vec<&str> = ["query"]
        .into_iter()
        .chain(arguments.iter().copied())
        .collect();

    run_digua(report_directory, &query_arguments)
}
