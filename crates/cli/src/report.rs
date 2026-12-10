use std::io::Write;
use std::path::{Path, PathBuf};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use digua_core::schema::Snapshot;
use digua_core::summary::render_summary;
use digua_core::ui_language::UiLanguage;
use digua_core::view::ViewData;
use flate2::Compression;
use flate2::write::GzEncoder;

use crate::report_summary::VIEW_DATA_FILE;

const REPORT_TEMPLATE: &str = include_str!("../assets/report-template.html");
const DATA_ELEMENT: &str =
    r#"<script id="digua-data" type="application/json">__DIGUA_DATA__</script>"#;
const SERVE_DATA_ELEMENT: &str =
    r#"<script id="digua-data" type="application/json">__DIGUA_SERVE__</script>"#;
const GZIP_DATA_ELEMENT_START: &str =
    r#"<script id="digua-data" type="application/octet-stream" data-encoding="gzip+base64">"#;
const DATA_ELEMENT_END: &str = "</script>";

pub fn write_report(
    view_data: &ViewData,
    (base_snapshot, head_snapshot): (&Snapshot, &Snapshot),
    output_directory: &Path,
    language: UiLanguage,
) -> Result<PathBuf, String> {
    let view_json = serde_json::to_string(view_data)
        .map_err(|error| format!("view data could not be serialized: {error}"))?;
    let report_html = render_html(&view_json)?;
    let summary_path = output_directory.join("summary.md");

    std::fs::create_dir_all(output_directory)
        .map_err(|error| format!("output directory could not be created: {error}"))?;
    std::fs::write(output_directory.join(VIEW_DATA_FILE), &view_json)
        .map_err(|error| format!("{VIEW_DATA_FILE} could not be written: {error}"))?;
    std::fs::write(output_directory.join("report.html"), report_html)
        .map_err(|error| format!("report.html could not be written: {error}"))?;
    std::fs::write(&summary_path, render_summary(view_data, language))
        .map_err(|error| format!("summary.md could not be written: {error}"))?;
    write_json(&output_directory.join("base-snapshot.json"), base_snapshot)?;
    write_json(&output_directory.join("head-snapshot.json"), head_snapshot)?;

    Ok(summary_path)
}

fn write_json(path: &Path, snapshot: &Snapshot) -> Result<(), String> {
    let text = serde_json::to_string(snapshot)
        .map_err(|error| format!("{} could not be serialized: {error}", path.display()))?;

    std::fs::write(path, text)
        .map_err(|error| format!("{} could not be written: {error}", path.display()))
}

pub fn render_serve_page() -> Result<String, String> {
    ensure_data_element()?;

    Ok(REPORT_TEMPLATE.replacen(DATA_ELEMENT, SERVE_DATA_ELEMENT, 1))
}

fn ensure_data_element() -> Result<(), String> {
    if REPORT_TEMPLATE.contains(DATA_ELEMENT) {
        return Ok(());
    }

    Err(format!(
        "report template has no {DATA_ELEMENT} to fill; rebuild the viewer"
    ))
}

fn render_html(impact_json: &str) -> Result<String, String> {
    let encoded_data = encode_gzip_base64(impact_json)?;
    let data_element = format!("{GZIP_DATA_ELEMENT_START}{encoded_data}{DATA_ELEMENT_END}");

    ensure_data_element()?;

    Ok(REPORT_TEMPLATE.replacen(DATA_ELEMENT, &data_element, 1))
}

fn encode_gzip_base64(impact_json: &str) -> Result<String, String> {
    let mut encoder = GzEncoder::new(Vec::new(), Compression::best());

    encoder
        .write_all(impact_json.as_bytes())
        .map_err(|error| format!("report data could not be compressed: {error}"))?;

    let compressed_json = encoder
        .finish()
        .map_err(|error| format!("report data could not be compressed: {error}"))?;

    Ok(STANDARD.encode(compressed_json))
}

#[cfg(test)]
mod tests {
    use std::io::Read;

    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    use flate2::read::GzDecoder;

    use super::{DATA_ELEMENT_END, GZIP_DATA_ELEMENT_START, render_html};

    fn decode_embedded_data(report_html: &str) -> String {
        let encoded_data = report_html
            .split(GZIP_DATA_ELEMENT_START)
            .nth(1)
            .and_then(|rest| rest.split(DATA_ELEMENT_END).next())
            .unwrap();
        let compressed_json = STANDARD.decode(encoded_data).unwrap();
        let mut impact_json = String::new();

        GzDecoder::new(compressed_json.as_slice())
            .read_to_string(&mut impact_json)
            .unwrap();

        impact_json
    }

    #[test]
    fn embedded_data_decompresses_to_the_same_json() {
        let impact_json = r#"{"name":"</script><b>訂單</b>","route":"/orders"}"#;
        let report_html = render_html(impact_json).unwrap();

        assert_eq!(decode_embedded_data(&report_html), impact_json);
    }

    #[test]
    fn template_placeholder_is_replaced_by_the_gzip_element() {
        let report_html = render_html("{}").unwrap();

        assert!(!report_html.contains("__DIGUA_DATA__"));
        assert_eq!(report_html.matches(r#"id="digua-data""#).count(), 1);
    }
}
