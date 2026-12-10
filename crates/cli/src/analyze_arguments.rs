use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use clap::Args;
use digua_core::extension::{ReportExtensions, ReportInputs, compose_report_extensions};
use digua_core::impact::trace_impact;
use digua_core::link::merge_snapshots;
use digua_core::schema::Snapshot;
use digua_core::sql::merge_schema_sources;
use digua_core::ui_language::UiLanguage;

use crate::analysis_stage::AnalysisStage;
use crate::git;
use crate::report;
use crate::runner::{self, ExtractorRuntime};
use crate::schema_files;

/// `digua analyze` 的參數：要比的 repo、兩個版本、extractor 與輸出資料夾。
#[derive(Args)]
pub struct AnalyzeArguments {
    /// 要分析的 git repo。
    #[arg(long)]
    pub repo: PathBuf,
    /// 目標 branch 或 commit；實際比的是它和 head 的 merge-base。
    #[arg(long)]
    pub base: String,
    /// MR 的 head commit。
    #[arg(long)]
    pub head: String,
    /// C# extractor 的 digua-extractor-csharp.dll，用 dotnet 執行。
    #[arg(long, alias = "extractor")]
    pub csharp_extractor: Option<PathBuf>,
    /// TypeScript extractor 的 digua-extractor-typescript.cjs，用 node 執行。
    #[arg(long)]
    pub typescript_extractor: Option<PathBuf>,
    /// 報告輸出的資料夾。
    #[arg(long)]
    pub out: PathBuf,
    /// CI 匯出的資料表結構（schema dump），優先序高於 SQL migration 與 EF Core。
    #[arg(long)]
    pub schema_dump: Option<PathBuf>,
    /// 原始碼連結的網址樣板，原樣交給 viewer，例如 `https://host/group/repo/-/blob/{revision}/{path}#L{line}`。
    #[arg(long)]
    pub source_url: Option<String>,
}

pub fn run_analyze(
    arguments: &AnalyzeArguments,
    language: UiLanguage,
    report_stage: &dyn Fn(AnalysisStage),
) -> Result<PathBuf, String> {
    let extractors = list_extractors(arguments)?;

    report_stage(AnalysisStage::Resolve);

    let head = git::resolve_commit(&arguments.repo, &arguments.head)?;
    let base = git::find_merge_base(&arguments.repo, &arguments.base, &head)?;
    let workspace = tempfile::tempdir()
        .map_err(|error| format!("temporary directory could not be created: {error}"))?;

    let head_tree = workspace.path().join("head");
    let (base_snapshot, head_snapshot) = extract_revisions(
        (arguments, language),
        &extractors,
        (&base, &head),
        workspace.path(),
        report_stage,
    )?;
    let mut impact_report = trace_impact(&base_snapshot, &head_snapshot);

    report_stage(AnalysisStage::Compose);
    impact_report.extensions = compose_extensions(
        arguments,
        &head_tree,
        (&base, &head),
        (&base_snapshot, &head_snapshot),
        impact_report.traced_symbols(),
    )?;

    report::write_report(
        &impact_report,
        (&base_snapshot, &head_snapshot),
        &arguments.out,
        language,
    )
}

fn extract_revisions(
    (arguments, language): (&AnalyzeArguments, UiLanguage),
    extractors: &[(ExtractorRuntime, PathBuf)],
    (base, head): (&str, &str),
    workspace: &Path,
    report_stage: &dyn Fn(AnalysisStage),
) -> Result<(Snapshot, Snapshot), String> {
    let head_tree = workspace.join("head");

    if base == head {
        report_stage(AnalysisStage::ExtractHead);

        let head_snapshot = extract_revision((arguments, language), extractors, head, &head_tree)?;

        return Ok((head_snapshot.clone(), head_snapshot));
    }

    report_stage(AnalysisStage::ExtractBase);

    let base_snapshot = extract_revision(
        (arguments, language),
        extractors,
        base,
        &workspace.join("base"),
    )?;

    report_stage(AnalysisStage::ExtractHead);

    let head_snapshot = extract_revision((arguments, language), extractors, head, &head_tree)?;

    Ok((base_snapshot, head_snapshot))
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
    (arguments, language): (&AnalyzeArguments, UiLanguage),
    extractors: &[(ExtractorRuntime, PathBuf)],
    revision: &str,
    tree_root: &Path,
) -> Result<Snapshot, String> {
    std::fs::create_dir_all(tree_root)
        .map_err(|error| format!("{} could not be created: {error}", tree_root.display()))?;
    git::export_tree(&arguments.repo, revision, tree_root)?;

    let snapshots = extractors
        .iter()
        .map(|(runtime, extractor)| {
            runner::run_extractor((*runtime, extractor), tree_root, revision, language)
        })
        .collect::<Result<Vec<Snapshot>, String>>()?;

    Ok(merge_snapshots(revision, snapshots))
}
