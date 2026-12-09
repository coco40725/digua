#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

mod analysis_job;
mod analysis_stage;
mod analysis_status;
mod analyze_arguments;
mod change_listing;
mod clock;
mod context_command;
mod extractor_paths;
mod folder_listing;
mod forge_remote;
mod git;
mod http_exchange;
mod http_request;
mod http_response;
mod merge_request;
mod merge_request_link;
mod merge_request_lookup;
mod note_command;
mod opened_report;
mod plain_text;
mod query_command;
mod recent_projects;
mod report;
mod report_cache;
mod report_folder;
mod report_source;
mod report_summary;
mod repository_failure;
mod runner;
mod saved_report;
mod schema_files;
mod serve_command;
mod start_session;
mod start_state;
mod ui_language;
mod user_dirs;

use std::process::ExitCode;

use analyze_arguments::{AnalyzeArguments, run_analyze};
use clap::{Parser, Subcommand};
use context_command::ContextCommand;
use note_command::NoteCommand;
use query_command::QueryCommand;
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

fn main() -> ExitCode {
    let command_line = CommandLine::parse();
    let outcome = match command_line.command {
        DiguaCommand::Analyze(arguments) => run_analyze(&arguments, &|_| ())
            .map(|summary_path| (summary_path.display().to_string(), 0)),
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
