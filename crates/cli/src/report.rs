use std::path::{Path, PathBuf};

use digua_core::impact::ImpactReport;
use digua_core::summary::render_summary;

pub fn write_report(report: &ImpactReport, output_directory: &Path) -> Result<PathBuf, String> {
    let impact_json = serde_json::to_string_pretty(report)
        .map_err(|error| format!("impact report could not be serialized: {error}"))?;
    let summary_path = output_directory.join("summary.md");

    std::fs::create_dir_all(output_directory)
        .map_err(|error| format!("output directory could not be created: {error}"))?;
    std::fs::write(output_directory.join("impact.json"), impact_json)
        .map_err(|error| format!("impact.json could not be written: {error}"))?;
    std::fs::write(&summary_path, render_summary(report))
        .map_err(|error| format!("summary.md could not be written: {error}"))?;

    Ok(summary_path)
}
