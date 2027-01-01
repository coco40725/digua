//! 功能：追出改動影響到哪裡
//! 規則：改了後端方法，會列出同一個 repo 裡受影響的前端頁面和 API

use base64::Engine;
use std::io::Read;

use base64::engine::general_purpose::STANDARD;
use flate2::read::GzDecoder;

use crate::fixtures::monorepo::analyze_changed_repository;

/// 影響到 `/orders`、`/orders/:id/edit` 兩個頁面，以及 `Query.orders`、`PUT /orders/{id}` 兩支 API（要先 build 兩個 extractor 才會跑）
#[test]
#[ignore = "needs both extractors built; run with --ignored and DIGUA_E2E_CSHARP_EXTRACTOR, DIGUA_E2E_TYPESCRIPT_EXTRACTOR"]
fn backend_change_reaches_the_frontend_pages_in_the_same_repository() {
    let workspace = tempfile::tempdir().unwrap();
    let report_directory = analyze_changed_repository(workspace.path()).unwrap();
    let summary = std::fs::read_to_string(report_directory.join("summary.md")).unwrap();

    assert!(summary.contains("- 頁面（1）：`/orders`\n"), "{summary}");
    assert!(
        summary.contains("- GraphQL（1）：`Query.orders`"),
        "{summary}"
    );
    assert!(
        summary.contains("- 頁面（1）：`/orders/:id/edit`"),
        "{summary}"
    );
    assert!(
        summary.contains("- HTTP（1）：`PUT /orders/{id}`"),
        "{summary}"
    );
    assert!(
        summary.contains("前端送出的請求 2 個，0 個對不上後端入口。"),
        "{summary}"
    );

    let report_html = std::fs::read_to_string(report_directory.join("report.html")).unwrap();
    let view_json = std::fs::read_to_string(report_directory.join("view-data.json")).unwrap();
    let embedded_json = decode_embedded_data(&report_html).unwrap();

    assert!(!report_html.contains("__DIGUA_DATA__"));
    assert_eq!(embedded_json, view_json);
    assert!(
        embedded_json.contains(r#""route":"/orders""#),
        "{embedded_json}"
    );
}

fn decode_embedded_data(report_html: &str) -> Result<String, String> {
    let encoded_data = report_html
        .split(r#"<script id="digua-data" type="application/octet-stream" data-encoding="gzip+base64">"#)
        .nth(1)
        .and_then(|rest| rest.split("</script>").next())
        .ok_or("report.html has no gzip+base64 data element")?;
    let compressed_json = STANDARD
        .decode(encoded_data)
        .map_err(|error| error.to_string())?;
    let mut embedded_json = String::new();

    GzDecoder::new(compressed_json.as_slice())
        .read_to_string(&mut embedded_json)
        .map_err(|error| error.to_string())?;

    Ok(embedded_json)
}
