use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use clap::Args;
use digua_core::merge::merge_snapshots;
use digua_core::schema::Snapshot;
use digua_core::trace::sql::merge_schema_sources;
use digua_core::trace::trace_impact;
use digua_core::ui_language::UiLanguage;
use digua_core::view::architecture::{
    SystemClass, collect_rendered_classes, collect_test_classes, strip_tests,
};
use digua_core::view::{
    ReportExtensions, ReportInputs, ViewData, build_view_data, compose_report_extensions,
};

use crate::analysis_progress::AnalysisProgress;
use crate::analysis_stage::AnalysisStage;
use crate::cancel_signal::CancelSignal;
use crate::complexity_scan::load_complexity_rules;
use crate::extract_step::ExtractStep;
use crate::git;
use crate::guard_sources::load_guard_sources;
use crate::host_platform::HostPlatform;
use crate::repo_file::RepoFile;
use crate::report;
use crate::report_source::ReportSource;
use crate::runner::{self, ExtractorRuntime};
use crate::runtime_need::select_extractors;
use crate::saved_snapshots::SavedSnapshots;
use crate::schema_files;
use crate::unused_import_scan::load_unused_import_rules;

type TestEvidence = (Vec<SystemClass>, BTreeMap<String, BTreeSet<String>>);

/// Arguments of `digua analyze`: the repo, two revisions, the extractors and the output folder.
#[derive(Args)]
pub struct AnalyzeArguments {
    /// The git repo to analyze.
    #[arg(long)]
    pub repo: PathBuf,
    /// Target branch or commit, compared through its merge base with head; the same revision as --head gives an architecture-only report.
    #[arg(long)]
    pub base: String,
    /// The head commit of the merge request, or the branch to describe in an architecture-only report.
    #[arg(long)]
    pub head: String,
    /// The C# extractor, digua-extractor-csharp.dll, run with dotnet.
    #[arg(long, alias = "extractor")]
    pub csharp_extractor: Option<PathBuf>,
    /// The TypeScript extractor, digua-extractor-typescript.cjs, run with node.
    #[arg(long)]
    pub typescript_extractor: Option<PathBuf>,
    /// Folder to write the report into.
    #[arg(long)]
    pub out: PathBuf,
    /// Table structure exported by CI (a schema dump); takes priority over SQL migrations and EF Core.
    #[arg(long)]
    pub schema_dump: Option<PathBuf>,
    /// URL template for source links, passed to the viewer as is, e.g. `https://host/group/repo/-/blob/{revision}/{path}#L{line}`.
    #[arg(long)]
    pub source_url: Option<String>,
}

pub fn run_analyze(
    (arguments, saved_snapshots): (&AnalyzeArguments, &SavedSnapshots),
    (language, cancel_signal): (UiLanguage, &CancelSignal),
    report_progress: &dyn Fn(AnalysisProgress),
) -> Result<PathBuf, String> {
    let given_extractors = list_extractors(arguments)?;

    report_progress(AnalysisStage::Resolve.into());

    let (base, head) = resolve_revisions(arguments)?;
    let extractors =
        select_runnable_extractors(given_extractors, &arguments.repo, (&base, &head), language)?;
    let workspace = tempfile::tempdir()
        .map_err(|error| format!("temporary directory could not be created: {error}"))?;

    let head_tree = workspace.path().join("head");
    let full_snapshots = extract_revisions(
        (arguments, saved_snapshots),
        (language, cancel_signal),
        &extractors,
        (&base, &head),
        workspace.path(),
        report_progress,
    )?;
    let (base_snapshot, head_snapshot, test_evidence) = split_tests(&full_snapshots);
    let impact_report = trace_impact(&base_snapshot, &head_snapshot);

    report_progress(AnalysisStage::Compose.into());

    let traced_symbols = impact_report.traced_symbols();
    let extensions = compose_extensions(
        arguments,
        &head_tree,
        (&base, &head),
        (&base_snapshot, &head_snapshot),
        (traced_symbols, test_evidence),
    )?;
    let view_data = build_view_data(&impact_report, (&base_snapshot, &head_snapshot), extensions);

    cancel_signal.ensure_active()?;

    replace_report(&view_data, &full_snapshots, &arguments.out, language)
}

fn resolve_revisions(arguments: &AnalyzeArguments) -> Result<(String, String), String> {
    let head = git::resolve_commit(&arguments.repo, &arguments.head)?;
    let base = git::find_merge_base(&arguments.repo, &arguments.base, &head)?;

    Ok((base, head))
}

fn replace_report(
    view_data: &ViewData,
    (base_snapshot, head_snapshot): &(Snapshot, Snapshot),
    report_folder: &Path,
    language: UiLanguage,
) -> Result<PathBuf, String> {
    ReportSource::remove(report_folder)?;

    report::write_report(
        view_data,
        (base_snapshot, head_snapshot),
        report_folder,
        language,
    )
}

fn extract_revisions(
    context: (&AnalyzeArguments, &SavedSnapshots),
    run_options: (UiLanguage, &CancelSignal),
    extractors: &[(ExtractorRuntime, PathBuf)],
    (base, head): (&str, &str),
    workspace: &Path,
    report_progress: &dyn Fn(AnalysisProgress),
) -> Result<(Snapshot, Snapshot), String> {
    let head_tree = workspace.join("head");
    let head_revision = (AnalysisStage::ExtractHead, head, head_tree.as_path());

    if base == head {
        let head_snapshot = extract_revision(
            context,
            run_options,
            extractors,
            head_revision,
            report_progress,
        )?;

        return Ok((head_snapshot.clone(), head_snapshot));
    }

    let base_tree = workspace.join("base");
    let base_revision = (AnalysisStage::ExtractBase, base, base_tree.as_path());
    let base_snapshot = extract_revision(
        context,
        run_options,
        extractors,
        base_revision,
        report_progress,
    )?;
    let head_snapshot = extract_revision(
        context,
        run_options,
        extractors,
        head_revision,
        report_progress,
    )?;

    Ok((base_snapshot, head_snapshot))
}

fn split_tests(
    (base_snapshot, head_snapshot): &(Snapshot, Snapshot),
) -> (Snapshot, Snapshot, TestEvidence) {
    let test_evidence = (
        collect_test_classes(head_snapshot),
        collect_rendered_classes(head_snapshot),
    );

    (
        strip_tests(base_snapshot),
        strip_tests(head_snapshot),
        test_evidence,
    )
}

fn compose_extensions(
    arguments: &AnalyzeArguments,
    head_tree: &Path,
    (base, head): (&str, &str),
    (base_snapshot, head_snapshot): (&Snapshot, &Snapshot),
    (traced_symbols, (test_classes, rendered_classes)): (BTreeSet<String>, TestEvidence),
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

    let repo_files = RepoFile::list(head_tree);
    let guard_sources = load_guard_sources(&repo_files);
    let inputs = ReportInputs {
        guard_sources,
        complexity_rules: load_complexity_rules(&repo_files),
        unused_import_rules: load_unused_import_rules(&repo_files),
        schema_tables: merged_schema.tables,
        repository_diff: git::load_repository_diff(&arguments.repo, base, head)?,
        source_url: arguments.source_url.clone(),
        traced_symbols,
        test_classes,
        rendered_classes,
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

fn select_runnable_extractors(
    given_extractors: Vec<(ExtractorRuntime, PathBuf)>,
    repository: &Path,
    (base, head): (&str, &str),
    language: UiLanguage,
) -> Result<Vec<(ExtractorRuntime, PathBuf)>, String> {
    let mut tracked_paths = git::list_tracked_paths(repository, head)?;

    if base != head {
        tracked_paths.extend(git::list_tracked_paths(repository, base)?);
    }

    let is_located = |runtime: ExtractorRuntime| runtime.locate().is_some();

    select_extractors(
        given_extractors,
        &tracked_paths,
        (&is_located, &ExtractorRuntime::find_broken_setting),
        (HostPlatform::detect(), language),
    )
}

fn extract_revision(
    (arguments, saved_snapshots): (&AnalyzeArguments, &SavedSnapshots),
    (language, cancel_signal): (UiLanguage, &CancelSignal),
    extractors: &[(ExtractorRuntime, PathBuf)],
    (stage, revision, tree_root): (AnalysisStage, &str, &Path),
    report_progress: &dyn Fn(AnalysisProgress),
) -> Result<Snapshot, String> {
    let steps = list_extract_steps(extractors);
    let report_step =
        |current_step| report_progress(AnalysisProgress::new(stage, steps.clone(), current_step));

    report_step(ExtractStep::Export);
    std::fs::create_dir_all(tree_root)
        .map_err(|error| format!("{} could not be created: {error}", tree_root.display()))?;
    git::export_tree(&arguments.repo, revision, tree_root, cancel_signal)?;

    if let Some(saved_snapshot) = saved_snapshots.find(revision) {
        return Ok(saved_snapshot);
    }

    let snapshots = extractors
        .iter()
        .map(|(runtime, extractor)| {
            report_step(runtime.extract_step());

            runner::run_extractor(
                (*runtime, extractor),
                tree_root,
                revision,
                (language, cancel_signal),
            )
        })
        .collect::<Result<Vec<Snapshot>, String>>()?;

    cancel_signal.ensure_active()?;

    Ok(merge_snapshots(revision, snapshots))
}

fn list_extract_steps(extractors: &[(ExtractorRuntime, PathBuf)]) -> Vec<ExtractStep> {
    let extractor_steps = extractors.iter().map(|(runtime, _)| runtime.extract_step());

    std::iter::once(ExtractStep::Export)
        .chain(extractor_steps)
        .collect()
}
