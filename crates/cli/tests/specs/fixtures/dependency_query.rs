#![cfg(unix)]

use std::path::Path;
use std::process::Command;

use serde_json::Value;

pub type TestResult<T> = Result<T, Box<dyn std::error::Error>>;

pub fn run_git(repository: &Path, arguments: &[&str]) -> TestResult<()> {
    let status = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args([
            "-c",
            "user.name=digua",
            "-c",
            "user.email=digua@example.com",
        ])
        .args(arguments)
        .status()?;

    if status.success() {
        return Ok(());
    }

    Err(format!("git {arguments:?} failed").into())
}

pub fn describe_edges(edges: &Value) -> Vec<String> {
    edges
        .as_array()
        .into_iter()
        .flatten()
        .map(|edge| {
            format!("{} > {} ({})", edge["from"], edge["to"], edge["count"]).replace('"', "")
        })
        .collect()
}
