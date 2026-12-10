use std::io::Write;
use std::path::{Path, PathBuf};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use digua_core::query::refresh_feature_view;
use digua_core::schema::Snapshot;
use digua_core::summary::render_summary;
use digua_core::ui_language::UiLanguage;
use digua_core::view::ViewData;
use flate2::Compression;
use flate2::write::GzEncoder;

use crate::clock::read_utc_now;
use crate::report_folder::{list_view_names, load_view, save_view};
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
    refresh_feature_views(view_data, output_directory)?;

    Ok(summary_path)
}

fn refresh_feature_views(view_data: &ViewData, output_directory: &Path) -> Result<(), String> {
    let created_at = read_utc_now();

    for name in list_view_names(output_directory)? {
        if let Err(message) = refresh_saved_view(view_data, output_directory, &name, &created_at) {
            eprintln!("digua: feature view {name} could not be recomputed: {message}");
        }
    }

    Ok(())
}

fn refresh_saved_view(
    view_data: &ViewData,
    output_directory: &Path,
    name: &str,
    created_at: &str,
) -> Result<(), String> {
    let saved_view = load_view(output_directory, name)?;
    let saved_feature = saved_view
        .feature
        .ok_or_else(|| format!("view {name} is not a feature view"))?;
    let refreshed = refresh_feature_view(view_data, &saved_feature, created_at);

    save_view(output_directory, name, &refreshed).map(|_| ())
}

fn write_json(path: &Path, snapshot: &Snapshot) -> Result<(), String> {
    let text = serde_json::to_string(snapshot)
        .map_err(|error| format!("{} could not be serialized: {error}", path.display()))?;

    std::fs::write(path, text)
        .map_err(|error| format!("{} could not be written: {error}", path.display()))
}

pub fn render_serve_page(terminal_token: &str) -> Result<String, String> {
    let served_elements = format!(
        r#"{SERVE_DATA_ELEMENT}<script id="digua-terminal-token" type="text/plain">{terminal_token}</script>"#
    );

    ensure_data_element()?;

    Ok(REPORT_TEMPLATE.replacen(DATA_ELEMENT, &served_elements, 1))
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

    use digua_core::schema::Snapshot;
    use digua_core::trace::trace_impact;
    use digua_core::ui_language::UiLanguage;
    use digua_core::view::feature::{FeatureRequest, FeatureSeed, build_feature_view};
    use digua_core::view::{ReportExtensions, ViewData, build_view_data};
    use serde_json::{Value, json};

    use super::{DATA_ELEMENT_END, GZIP_DATA_ELEMENT_START, render_html, write_report};
    use crate::report_folder::{load_view, save_view};

    const API: &str = "cs:Api:M:Shop.OrderController.Update";
    const ORDER_LOAD: &str = "cs:Api:M:Shop.OrderService.Load";
    const INVOICE_LOAD: &str = "cs:Api:M:Shop.InvoiceService.Load";
    const NOTIFIER: &str = "cs:Api:M:Shop.OrderNotifier.Send";

    fn build_symbol(id: &str, route: Option<&str>) -> Value {
        let mut symbol = json!({
            "id": id,
            "kind": "method",
            "name": id.rsplit_once("Shop.").map_or(id, |(_, name)| name),
            "location": { "path": "Shop.cs", "start_line": 1, "end_line": 2 },
            "body_hash": "same",
        });

        if let Some(http_route) = route {
            symbol["entrypoint"] = json!({ "kind": "http", "route": http_route });
        }

        symbol
    }

    fn build_snapshot(revision: &str, symbols: &[Value], calls: &[(&str, &str)]) -> Snapshot {
        let edges: Vec<Value> = calls
            .iter()
            .map(|(from, to)| json!({ "from": from, "to": to, "kind": "calls", "resolution": "exact" }))
            .collect();

        serde_json::from_value(json!({
            "schema_version": 1,
            "revision": revision,
            "extractor": { "id": "test", "version": "0" },
            "projects": [],
            "symbols": symbols,
            "edges": edges,
            "db_access": [],
            "unresolved": [],
        }))
        .unwrap()
    }

    fn write_snapshot_report(directory: &std::path::Path, snapshot: &Snapshot) -> ViewData {
        let report = trace_impact(snapshot, snapshot);
        let view_data = build_view_data(&report, (snapshot, snapshot), ReportExtensions::default());

        write_report(
            &view_data,
            (snapshot, snapshot),
            directory,
            UiLanguage::English,
        )
        .unwrap();

        view_data
    }

    #[test]
    fn writing_a_report_for_a_new_head_recomputes_saved_feature_views_from_their_seeds() {
        let report = tempfile::tempdir().unwrap();
        let first = build_snapshot(
            "head-1",
            &[
                build_symbol(API, Some("PUT /orders/{id}")),
                build_symbol(ORDER_LOAD, None),
                build_symbol(INVOICE_LOAD, None),
            ],
            &[(API, ORDER_LOAD)],
        );
        let first_view = write_snapshot_report(report.path(), &first);
        let seeds = vec![
            FeatureSeed {
                target: "OrderService.Load".to_owned(),
                nodes: vec![ORDER_LOAD.to_owned()],
            },
            FeatureSeed {
                target: "InvoiceService.Load".to_owned(),
                nodes: vec![INVOICE_LOAD.to_owned()],
            },
        ];
        let request = FeatureRequest {
            name: "orders".to_owned(),
            created_at: "2026-12-10T00:00:00Z".to_owned(),
            seeds,
        };

        save_view(
            report.path(),
            "orders",
            &build_feature_view(&first_view, request),
        )
        .unwrap();

        let second = build_snapshot(
            "head-2",
            &[
                build_symbol(API, Some("PUT /orders/{id}")),
                build_symbol(ORDER_LOAD, None),
                build_symbol(NOTIFIER, None),
            ],
            &[(API, ORDER_LOAD), (ORDER_LOAD, NOTIFIER)],
        );

        write_snapshot_report(report.path(), &second);

        let refreshed = load_view(report.path(), "orders").unwrap();
        let feature = refreshed.feature.unwrap();
        let coverage = refreshed.coverage.feature.unwrap();

        assert_eq!(refreshed.head, "head-2");
        assert!(refreshed.nodes.iter().any(|node| node.id == NOTIFIER));
        assert_eq!(coverage.unresolved_seeds, ["InvoiceService.Load"]);
        assert_eq!(feature.seeds[1].target, "InvoiceService.Load");
        assert_ne!(feature.created_at, "2026-12-10T00:00:00Z");
    }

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
