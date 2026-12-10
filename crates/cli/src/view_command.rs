use std::path::{Path, PathBuf};

use clap::Subcommand;
use digua_core::graph::CodeGraph;
use digua_core::query::{
    TargetLookup, build_view_graph_index, list_target_nodes, resolve_note_target,
};
use digua_core::view::ViewData;
use digua_core::view::feature::{FeatureRequest, FeatureSeed, build_feature_view};
use serde_json::{Value, json};

use crate::clock::read_utc_now;
use crate::report_folder::{ensure_view_name, load_view_data, save_view};

const AMBIGUOUS_EXIT_CODE: u8 = 2;

/// `digua view`: compute a view from the report and save it for the viewer.
#[derive(Subcommand)]
pub enum ViewCommand {
    /// Compute the subgraph of a feature from seeds: down to tables and external services, up to the pages, APIs and jobs that reach them.
    Feature {
        /// The output folder of `digua analyze`; an architecture-only report (--base and --head the same) fits best.
        #[arg(long)]
        report: PathBuf,
        /// A starting point, resolved like note targets: a symbol name or id, table:<name>, card:<card id>, or a page or API route. Repeat for more.
        #[arg(long = "seed", required = true)]
        seeds: Vec<String>,
        /// The view name; the view is saved as views/<name>.json in the report folder.
        #[arg(long, default_value = "feature")]
        name: String,
    },
}

impl ViewCommand {
    pub fn run(&self) -> Result<(String, u8), String> {
        match self {
            Self::Feature {
                report,
                seeds,
                name,
            } => run_feature(report, seeds, name),
        }
    }
}

enum SeedLookup {
    Resolved(Vec<FeatureSeed>),
    Ambiguous(Value),
}

enum SeedAnswer {
    Found(FeatureSeed),
    Ambiguous(Value),
}

fn run_feature(report: &Path, targets: &[String], name: &str) -> Result<(String, u8), String> {
    ensure_view_name(name)?;

    let source = load_view_data(report)?;
    let seeds = match resolve_seeds(&source, targets)? {
        SeedLookup::Resolved(seeds) => seeds,
        SeedLookup::Ambiguous(answer) => return Ok((answer.to_string(), AMBIGUOUS_EXIT_CODE)),
    };
    let request = FeatureRequest {
        name: name.to_owned(),
        created_at: read_utc_now(),
        seeds,
    };
    let feature_view = build_feature_view(&source, request);
    let view_path = save_view(report, name, &feature_view)?;
    let mut answer = describe_feature_view(&feature_view);

    answer["path"] = json!(view_path.display().to_string());

    Ok((answer.to_string(), 0))
}

fn resolve_seeds(source: &ViewData, targets: &[String]) -> Result<SeedLookup, String> {
    let graph = build_view_graph_index(source);
    let mut seeds: Vec<FeatureSeed> = Vec::new();

    for target in targets {
        match resolve_seed(source, &graph, target)? {
            SeedAnswer::Found(seed) => seeds.push(seed),
            SeedAnswer::Ambiguous(candidates) => return Ok(SeedLookup::Ambiguous(candidates)),
        }
    }

    Ok(SeedLookup::Resolved(seeds))
}

fn resolve_seed(source: &ViewData, graph: &CodeGraph, target: &str) -> Result<SeedAnswer, String> {
    let note_target = match resolve_note_target(graph, target) {
        TargetLookup::Found(note_target) => note_target,
        TargetLookup::Ambiguous(candidates) => {
            return Ok(SeedAnswer::Ambiguous(
                json!({ "seed": target, "candidates": candidates }),
            ));
        }
        TargetLookup::Missing => return Err(format!("nothing in the report matches {target}")),
    };
    let nodes = list_target_nodes(source, &note_target);

    if nodes.is_empty() {
        return Err(format!("nothing in the report matches {target}"));
    }

    Ok(SeedAnswer::Found(FeatureSeed {
        target: target.to_owned(),
        nodes,
    }))
}

pub fn describe_feature_view(view: &ViewData) -> Value {
    let feature_coverage = view.coverage.feature.as_ref();
    let cut_at = feature_coverage.map_or(&[][..], |coverage| coverage.cut_at.as_slice());
    let omitted_paths = feature_coverage.map_or(0, |coverage| coverage.omitted_paths);
    let Some(feature) = &view.feature else {
        return json!({ "kind": view.kind, "error": "not a feature view" });
    };

    json!({
        "name": feature.name,
        "created_at": feature.created_at,
        "base": view.base,
        "head": view.head,
        "seeds": feature.seeds,
        "node_count": view.nodes.len(),
        "edge_count": view.edges.len(),
        "entrypoint_count": feature.entrypoints.len(),
        "resource_count": feature.resources.len(),
        "path_count": feature.paths.len(),
        "unreached_seeds": view.coverage.unreached,
        "truncated": !cut_at.is_empty() || omitted_paths > 0,
        "cut_at": cut_at,
        "omitted_paths": omitted_paths,
    })
}
