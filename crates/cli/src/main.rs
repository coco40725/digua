#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod agent_docs;
mod analysis_job;
mod analysis_progress;
mod analysis_stage;
mod analysis_status;
mod analyze_arguments;
mod analyzer_fingerprint;
mod branch_lag;
mod browser_launch;
mod cancel_signal;
mod change_listing;
mod change_request;
mod checksum_list;
mod clock;
mod complexity_scan;
mod context_command;
mod doctor_command;
mod dotnet_complexity;
mod dotnet_unused_imports;
mod editorconfig_text;
mod extract_step;
mod extractor_paths;
mod focus_command;
mod folder_listing;
mod forge_remote;
mod freshness_check;
mod freshness_status;
mod freshness_watch;
mod git;
mod guard_rules;
mod guard_sources;
mod host_platform;
mod http_exchange;
mod http_request;
mod http_response;
mod install_swap;
mod lint_complexity;
mod lint_config_file;
mod lint_config_text;
mod lint_script_scope;
mod lint_unused_imports;
mod mechanism_text;
mod merge_request;
mod merge_request_link;
mod merge_request_lookup;
mod opened_report;
mod plain_text;
mod process_tree;
mod program_search;
mod query_command;
mod received_request;
mod recent_projects;
mod release_asset;
mod repo_file;
mod report;
mod report_cache;
mod report_folder;
mod report_locator;
mod report_session;
mod report_source;
mod report_summary;
mod repository_failure;
mod runner;
mod runtime_need;
mod saved_report;
mod saved_snapshots;
mod schema_files;
mod scrollback;
mod self_update_command;
mod serve_command;
mod serve_record;
mod serve_registration;
mod setup_check;
mod setup_item;
mod setup_probe;
mod skill_command;
mod source_snippet;
mod start_session;
mod start_state;
mod terminal_attachment;
mod terminal_command;
mod terminal_connection;
mod terminal_endpoint;
mod terminal_event;
mod terminal_exit;
mod terminal_input;
mod terminal_preset;
mod terminal_process;
mod terminal_session;
mod terminal_token;
mod terminal_upgrade;
#[cfg(test)]
mod test_paths;
mod unused_import_scan;
mod user_dirs;
mod version_number;
mod web_socket_headers;

use std::process::ExitCode;

use agent_docs::AGENT_GUIDE;
use analyze_arguments::{AnalyzeArguments, run_analyze};
use cancel_signal::CancelSignal;
use clap::{Parser, Subcommand};
use context_command::ContextCommand;
use digua_core::ui_language::UiLanguage;
use doctor_command::DoctorCommand;
use focus_command::FocusCommand;
use query_command::QueryCommand;
use saved_snapshots::SavedSnapshots;
use self_update_command::SelfUpdateCommand;
use serve_command::ServeCommand;
use skill_command::SkillCommand;

/// digua: trace a merge request's changes up to the pages and APIs they affect.
#[derive(Parser)]
#[command(name = "digua", version)]
struct CommandLine {
    #[command(subcommand)]
    command: DiguaCommand,
}

const LOCALE_VARIABLES: [&str; 3] = ["LC_ALL", "LC_MESSAGES", "LANG"];

#[derive(Subcommand)]
enum DiguaCommand {
    /// Compare two revisions and write view-data.json, report.html and summary.md.
    Analyze(AnalyzeArguments),
    /// Answer a question from a report folder: symbol, impact, table, route or search.
    Query(QueryCommand),
    /// Show what the viewer is looking at right now.
    Context(ContextCommand),
    /// Focus the viewer's architecture map: expand seeds up and down, show cards, select members.
    Focus(FocusCommand),
    /// Open the viewer locally, sharing the current selection and focus with the agent.
    Serve(ServeCommand),
    /// Print the guide for agents: commands, output formats, exit codes.
    Guide,
    /// Show or install the agent skill (SKILL.md) that teaches any AI agent to use digua.
    #[command(subcommand)]
    Skill(SkillCommand),
    /// List what this computer has for git, .NET SDK, Node, gh, glab, the cache folder, the port and the extractors.
    Doctor(DoctorCommand),
    /// Replace this install with the latest release for this platform, after checking its SHA-256.
    SelfUpdate(SelfUpdateCommand),
}

fn main() -> ExitCode {
    let command_line = CommandLine::parse();
    let language = read_terminal_language();
    let outcome = match command_line.command {
        DiguaCommand::Analyze(arguments) => {
            let run_options = (language, &CancelSignal::default());

            run_analyze(
                (&arguments, &SavedSnapshots::default()),
                run_options,
                &|_| (),
            )
            .map(|summary_path| (summary_path.display().to_string(), 0))
        }
        DiguaCommand::Query(query) => query.run(language),
        DiguaCommand::Context(context) => context.run(language),
        DiguaCommand::Focus(focus) => focus.run(),
        DiguaCommand::Serve(serve) => serve.run(language),
        DiguaCommand::Guide => Ok((AGENT_GUIDE.trim_end().to_owned(), 0)),
        DiguaCommand::Skill(skill) => skill.run(),
        DiguaCommand::Doctor(doctor) => Ok((doctor.run(language), 0)),
        DiguaCommand::SelfUpdate(update) => update.run(language),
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

fn read_terminal_language() -> UiLanguage {
    let locale_values: Vec<Option<String>> = LOCALE_VARIABLES
        .iter()
        .map(|name| std::env::var(name).ok())
        .collect();
    let locale_variables: Vec<Option<&str>> = locale_values.iter().map(Option::as_deref).collect();

    UiLanguage::parse_locale_variables(&locale_variables)
}
