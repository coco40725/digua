use std::io::Write;
use std::path::{Path, PathBuf};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use digua_core::query::build_focus;
use digua_core::schema::Snapshot;
use digua_core::summary::render_summary;
use digua_core::ui_language::UiLanguage;
use digua_core::view::ViewData;
use flate2::Compression;
use flate2::write::GzEncoder;

use crate::clock::read_utc_now;
use crate::report_folder::{find_focus, save_focus};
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
    refresh_focus(view_data, output_directory);

    Ok(summary_path)
}

fn refresh_focus(view_data: &ViewData, output_directory: &Path) {
    if let Err(message) = refresh_saved_focus(view_data, output_directory) {
        eprintln!("digua: focus.json could not be recomputed: {message}");
    }
}

fn refresh_saved_focus(view_data: &ViewData, output_directory: &Path) -> Result<(), String> {
    let Some(saved) = find_focus(output_directory)? else {
        return Ok(());
    };
    let recomputed = build_focus(view_data, &saved.name, saved.request, &read_utc_now());

    save_focus(output_directory, &recomputed).map(|_| ())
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

/// 功能：agent 聚焦
/// 規則：報告重做後，原本的焦點照新的程式重算，找不到的目標會列出來
#[cfg(test)]
mod refreshed_focus_tests {

    use digua_core::query::{FocusRequest, UnresolvedReason, build_focus};
    use digua_core::schema::Snapshot;
    use digua_core::trace::trace_impact;
    use digua_core::ui_language::UiLanguage;
    use digua_core::view::{ReportExtensions, ViewData, build_view_data};
    use serde_json::{Value, json};

    use super::write_report;
    use crate::report_folder::{find_focus, save_focus};

    const API: &str = "cs:Api:M:Shop.OrderController.Update";

    const ORDER_LOAD: &str = "cs:Api:M:Shop.OrderService.Load";

    const INVOICE_LOAD: &str = "cs:Api:M:Shop.InvoiceService.Load";

    const NOTIFIER: &str = "cs:Api:M:Shop.OrderNotifier.Send";

    /// 新版多了 `OrderNotifier.Send`，焦點把它納入；已刪掉的 `InvoiceService.Load` 列為找不到
    #[test]
    fn writing_a_report_for_a_new_head_recomputes_the_saved_focus_from_its_targets() {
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
        let request = FocusRequest {
            seeds: vec![
                "OrderService.Load".to_owned(),
                "InvoiceService.Load".to_owned(),
            ],
            ..FocusRequest::default()
        };

        save_focus(
            report.path(),
            &build_focus(&first_view, "orders", request, "2026-12-10T00:00:00Z"),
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

        let recomputed = find_focus(report.path()).unwrap().unwrap();

        assert_eq!(recomputed.head, "head-2");
        assert!(recomputed.members.iter().any(|member| member == NOTIFIER));
        assert_eq!(recomputed.unresolved.len(), 1);
        assert_eq!(recomputed.unresolved[0].target, "InvoiceService.Load");
        assert_eq!(recomputed.unresolved[0].reason, UnresolvedReason::Missing);
        assert_eq!(recomputed.request.seeds.len(), 2);
        assert_ne!(recomputed.created_at, "2026-12-10T00:00:00Z");
    }

    /// 原本沒有焦點，重做後也沒有
    #[test]
    fn writing_a_report_without_a_saved_focus_leaves_none() {
        let report = tempfile::tempdir().unwrap();
        let snapshot = build_snapshot("head-1", &[build_symbol(ORDER_LOAD, None)], &[]);

        write_snapshot_report(report.path(), &snapshot);

        assert_eq!(find_focus(report.path()).unwrap(), None);
    }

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
}

/// 功能：打開報告
/// 規則：報告檔可以單獨打開，資料都在裡面
#[cfg(test)]
mod standalone_report_tests {
    use std::io::Read;

    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    use flate2::read::GzDecoder;

    use super::{DATA_ELEMENT_END, GZIP_DATA_ELEMENT_START, render_html};

    /// 資料裡有 `</script>` 和中文，讀出來也一模一樣
    #[test]
    fn embedded_data_decompresses_to_the_same_json() {
        let impact_json = r#"{"name":"</script><b>訂單</b>","route":"/orders"}"#;
        let report_html = render_html(impact_json).unwrap();

        assert_eq!(decode_embedded_data(&report_html), impact_json);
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
}

/// 不是規則：格式契約
#[cfg(test)]
mod format_tests {

    use super::render_html;

    #[test]
    fn template_placeholder_is_replaced_by_the_gzip_element() {
        let report_html = render_html("{}").unwrap();

        assert!(!report_html.contains("__DIGUA_DATA__"));
        assert_eq!(report_html.matches(r#"id="digua-data""#).count(), 1);
    }
}
