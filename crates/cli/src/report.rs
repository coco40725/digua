use std::path::{Path, PathBuf};

use digua_core::impact::ImpactReport;
use digua_core::summary::render_summary;

const REPORT_TEMPLATE: &str = include_str!("../assets/report-template.html");
const DATA_PLACEHOLDER: &str = "__DIGUA_DATA__";

pub fn write_report(report: &ImpactReport, output_directory: &Path) -> Result<PathBuf, String> {
    let impact_json = serde_json::to_string_pretty(report)
        .map_err(|error| format!("impact report could not be serialized: {error}"))?;
    let summary_path = output_directory.join("summary.md");

    std::fs::create_dir_all(output_directory)
        .map_err(|error| format!("output directory could not be created: {error}"))?;
    std::fs::write(output_directory.join("impact.json"), &impact_json)
        .map_err(|error| format!("impact.json could not be written: {error}"))?;
    std::fs::write(
        output_directory.join("report.html"),
        render_html(&impact_json),
    )
    .map_err(|error| format!("report.html could not be written: {error}"))?;
    std::fs::write(&summary_path, render_summary(report))
        .map_err(|error| format!("summary.md could not be written: {error}"))?;

    Ok(summary_path)
}

fn render_html(impact_json: &str) -> String {
    let embedded_json = impact_json.replace('<', "\\u003c");

    REPORT_TEMPLATE.replacen(DATA_PLACEHOLDER, &embedded_json, 1)
}
