#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod forge;
mod git;
mod report;
mod runner;

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use clap::{Args, Parser, Subcommand};
use digua_core::impact::trace_impact;
use digua_core::link::merge_snapshots;
use digua_core::schema::Snapshot;
use runner::ExtractorRuntime;

/// digua：把一個 MR 的改動往上追到 API 入口。
#[derive(Parser)]
#[command(name = "digua", version)]
struct CommandLine {
    #[command(subcommand)]
    command: DiguaCommand,
}

#[derive(Subcommand)]
enum DiguaCommand {
    /// 比對兩個版本，寫出 impact.json 與 summary.md。
    Analyze(AnalyzeArguments),
    /// 把 summary.md 貼到 MR／PR，有舊的就原地更新。
    Publish(PublishArguments),
}

#[derive(Args)]
struct PublishArguments {
    /// 要貼到哪個平台。
    #[arg(long, value_enum)]
    forge: forge::Forge,
    /// analyze 輸出的報告資料夾。
    #[arg(long)]
    report: PathBuf,
    /// 完整報告的網址，會附在 comment 最後。
    #[arg(long)]
    artifact_url: Option<String>,
}

#[derive(Args)]
struct AnalyzeArguments {
    /// 要分析的 git repo。
    #[arg(long)]
    repo: PathBuf,
    /// 目標 branch 或 commit；實際比的是它和 head 的 merge-base。
    #[arg(long)]
    base: String,
    /// MR 的 head commit。
    #[arg(long)]
    head: String,
    /// C# extractor 的 digua-extractor-csharp.dll，用 dotnet 執行。
    #[arg(long, alias = "extractor")]
    csharp_extractor: Option<PathBuf>,
    /// TypeScript extractor 的 digua-extractor-typescript.cjs，用 node 執行。
    #[arg(long)]
    typescript_extractor: Option<PathBuf>,
    /// 報告輸出的資料夾。
    #[arg(long)]
    out: PathBuf,
}

fn main() -> ExitCode {
    let command_line = CommandLine::parse();
    let outcome = match command_line.command {
        DiguaCommand::Analyze(arguments) => {
            run_analyze(&arguments).map(|summary_path| summary_path.display().to_string())
        }
        DiguaCommand::Publish(arguments) => arguments
            .forge
            .publish_report(&arguments.report, arguments.artifact_url.as_deref()),
    };

    match outcome {
        Ok(message) => {
            println!("{message}");

            ExitCode::SUCCESS
        }
        Err(message) => {
            eprintln!("digua: {message}");

            ExitCode::FAILURE
        }
    }
}

fn run_analyze(arguments: &AnalyzeArguments) -> Result<PathBuf, String> {
    let extractors = list_extractors(arguments)?;
    let head = git::resolve_commit(&arguments.repo, &arguments.head)?;
    let base = git::find_merge_base(&arguments.repo, &arguments.base, &head)?;
    let workspace = tempfile::tempdir()
        .map_err(|error| format!("temporary directory could not be created: {error}"))?;
    let base_snapshot = extract_revision(
        arguments,
        &extractors,
        &base,
        &workspace.path().join("base"),
    )?;
    let head_snapshot = extract_revision(
        arguments,
        &extractors,
        &head,
        &workspace.path().join("head"),
    )?;
    let report = trace_impact(&base_snapshot, &head_snapshot);

    report::write_report(&report, &arguments.out)
}

fn list_extractors(
    arguments: &AnalyzeArguments,
) -> Result<Vec<(ExtractorRuntime, PathBuf)>, String> {
    let extractors: Vec<(ExtractorRuntime, PathBuf)> = [
        (ExtractorRuntime::Dotnet, &arguments.csharp_extractor),
        (ExtractorRuntime::Node, &arguments.typescript_extractor),
    ]
    .into_iter()
    .filter_map(|(runtime, extractor)| Some((runtime, extractor.clone()?)))
    .collect();

    if extractors.is_empty() {
        return Err(
            "give at least one of --csharp-extractor and --typescript-extractor".to_owned(),
        );
    }

    Ok(extractors)
}

fn extract_revision(
    arguments: &AnalyzeArguments,
    extractors: &[(ExtractorRuntime, PathBuf)],
    revision: &str,
    tree_root: &Path,
) -> Result<Snapshot, String> {
    std::fs::create_dir_all(tree_root)
        .map_err(|error| format!("{} could not be created: {error}", tree_root.display()))?;
    git::export_tree(&arguments.repo, revision, tree_root)?;

    let snapshots = extractors
        .iter()
        .map(|(runtime, extractor)| runner::run_extractor(*runtime, extractor, tree_root, revision))
        .collect::<Result<Vec<Snapshot>, String>>()?;

    Ok(merge_snapshots(revision, snapshots))
}
