#![allow(dead_code, reason = "每個測試檔只用到其中幾個 helper")]

use std::path::Path;
use std::process::{Command, Output};

use digua_core::schema::Snapshot;
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};
use serde_json::{Value, json};

pub const UPDATE_API: &str = "cs:Api:M:Shop.OrderController.Update";
pub const ORDER_LOAD: &str = "cs:Api:M:Shop.OrderService.Load";
pub const INVOICE_LOAD: &str = "cs:Api:M:Shop.InvoiceService.Load";
pub const ORDER_SAVE: &str = "cs:Api:M:Shop.OrderRepository.Save";

fn build_symbol(id: &str, name: &str, route: Option<&str>) -> Value {
    let mut symbol = json!({
        "id": id,
        "kind": "method",
        "name": name,
        "location": { "path": "Shop.cs", "start_line": 1, "end_line": 2 },
        "body_hash": "same",
    });

    if let Some(http_route) = route {
        symbol["entrypoint"] = json!({ "kind": "http", "route": http_route });
    }

    symbol
}

fn build_call(from: &str, to: &str) -> Value {
    json!({ "from": from, "to": to, "kind": "calls", "resolution": "exact" })
}

fn build_shop_snapshot() -> Value {
    json!({
        "schema_version": 1,
        "revision": "head",
        "extractor": { "id": "test", "version": "0" },
        "projects": [],
        "symbols": [
            build_symbol(UPDATE_API, "OrderController.Update", Some("PUT /orders/{id}")),
            build_symbol(ORDER_LOAD, "OrderService.Load", None),
            build_symbol(INVOICE_LOAD, "InvoiceService.Load", None),
            build_symbol(ORDER_SAVE, "OrderRepository.Save", None),
        ],
        "edges": [build_call(UPDATE_API, ORDER_LOAD), build_call(ORDER_LOAD, ORDER_SAVE)],
        "db_access": [{ "from": ORDER_SAVE, "sql": "UPDATE orders SET total = 1" }],
        "unresolved": [],
    })
}

pub const DRAFT_WRITER: &str = "ts:src/drafts.ts:saveDraft";

fn build_draft_snapshot() -> Value {
    let mut snapshot = build_shop_snapshot();

    if let Some(symbols) = snapshot["symbols"].as_array_mut() {
        symbols.push(build_symbol(DRAFT_WRITER, "saveDraft", None));
    }

    snapshot["channel_touches"] = json!([{
        "from": DRAFT_WRITER,
        "kind": "storage",
        "op": "write",
        "api": "localStorage.setItem",
        "channel": "localStorage:app.draft",
        "key_source": "literal",
    }]);

    snapshot
}

pub fn write_report(report_directory: &Path) -> Result<(), String> {
    write_snapshot_report(report_directory, build_shop_snapshot())
}

pub fn write_draft_report(report_directory: &Path) -> Result<(), String> {
    write_snapshot_report(report_directory, build_draft_snapshot())
}

fn write_snapshot_report(report_directory: &Path, snapshot_value: Value) -> Result<(), String> {
    let snapshot: Snapshot =
        serde_json::from_value(snapshot_value).map_err(|error| error.to_string())?;
    let report = trace_impact(&snapshot, &snapshot);
    let view_data = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let view_data_text = serde_json::to_string(&view_data).map_err(|error| error.to_string())?;

    std::fs::write(report_directory.join("view-data.json"), view_data_text)
        .map_err(|error| error.to_string())
}

pub fn run_digua(report_directory: &Path, arguments: &[&str]) -> Result<Output, String> {
    Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(arguments)
        .arg("--report")
        .arg(report_directory)
        .output()
        .map_err(|error| error.to_string())
}

pub fn run_digua_in_locale(
    report_directory: &Path,
    arguments: &[&str],
    locale: &str,
) -> Result<Output, String> {
    Command::new(env!("CARGO_BIN_EXE_digua"))
        .args(arguments)
        .arg("--report")
        .arg(report_directory)
        .env_remove("LC_MESSAGES")
        .env_remove("LANG")
        .env("LC_ALL", locale)
        .output()
        .map_err(|error| error.to_string())
}

pub fn parse_stdout(output: &Output) -> Result<Value, String> {
    serde_json::from_slice(&output.stdout).map_err(|error| error.to_string())
}
