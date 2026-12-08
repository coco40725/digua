#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod clock;
mod context_command;
mod git;
mod http_exchange;
mod http_request;
mod http_response;
mod note_command;
mod plain_text;
mod query_command;
mod report;
mod report_folder;
mod runner;
mod schema_files;
mod serve_command;

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use clap::{Args, Parser, Subcommand};
use context_command::ContextCommand;
use digua_core::extension::{ReportExtensions, ReportInputs, compose_report_extensions};
use digua_core::impact::trace_impact;
use digua_core::link::merge_snapshots;
use digua_core::schema::Snapshot;
use digua_core::sql::merge_schema_sources;
use note_command::NoteCommand;
use query_command::QueryCommand;
use runner::ExtractorRuntime;
use serve_command::ServeCommand;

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
    /// 從報告資料夾回答問題：symbol、impact、table、route。
    Query(QueryCommand),
    /// 在畫面上留筆記、列出、刪掉。
    #[command(subcommand)]
    Note(NoteCommand),
    /// viewer 目前在看什麼。
    Context(ContextCommand),
    /// 在本機開 viewer，跟 agent 共用筆記和目前的選取。
    Serve(ServeCommand),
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
    /// CI 匯出的資料表結構（schema dump），優先序高於 SQL migration 與 EF Core。
    #[arg(long)]
    schema_dump: Option<PathBuf>,
    /// 原始碼連結的網址樣板，原樣交給 viewer，例如 `https://host/group/repo/-/blob/{revision}/{path}#L{line}`。
    #[arg(long)]
    source_url: Option<String>,
}

fn main() -> ExitCode {
    let command_line = CommandLine::parse();
    let outcome = match command_line.command {
        DiguaCommand::Analyze(arguments) => {
            run_analyze(&arguments).map(|summary_path| (summary_path.display().to_string(), 0))
        }
        DiguaCommand::Query(query) => query.run(),
        DiguaCommand::Note(note) => note.run(),
        DiguaCommand::Context(context) => context.run(),
        DiguaCommand::Serve(serve) => serve.run(),
    };

    match outcome {
        Ok((message, exit_code)) => {
            println!("{message}");

            ExitCode::from(exit_code)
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
    let mut report = trace_impact(&base_snapshot, &head_snapshot);

    report.extensions = compose_extensions(
        arguments,
        &workspace.path().join("head"),
        (&base, &head),
        (&base_snapshot, &head_snapshot),
        report.traced_symbols(),
    )?;

    report::write_report(&report, (&base_snapshot, &head_snapshot), &arguments.out)
}

fn compose_extensions(
    arguments: &AnalyzeArguments,
    head_tree: &Path,
    (base, head): (&str, &str),
    (base_snapshot, head_snapshot): (&Snapshot, &Snapshot),
    traced_symbols: BTreeSet<String>,
) -> Result<ReportExtensions, String> {
    let schema_dump = arguments
        .schema_dump
        .as_deref()
        .map(schema_files::load_schema_dump)
        .transpose()?;
    let migrations = schema_files::load_migrations(head_tree)?;
    let merged_schema = merge_schema_sources(
        schema_dump.as_ref(),
        &migrations,
        &head_snapshot.schema_tables,
    );

    for statement in &merged_schema.unparsed_statements {
        eprintln!("digua: skipped a SQL statement it could not parse: {statement}");
    }

    let inputs = ReportInputs {
        schema_tables: merged_schema.tables,
        repository_diff: git::load_repository_diff(&arguments.repo, base, head)?,
        source_url: arguments.source_url.clone(),
        traced_symbols,
    };

    Ok(compose_report_extensions(
        base_snapshot,
        head_snapshot,
        inputs,
    ))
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
