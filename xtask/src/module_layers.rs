use crate::crate_layers::CrateLayers;

/// 各 crate 的模組分層；新模組先登記在這裡，決定它放哪一層。
pub const MODULE_LAYERS: &[CrateLayers] = &[
    CrateLayers {
        source_root: "crates/core/src/",
        layers: &[
            &["schema", "ui_language"],
            &["merge", "compare", "link"],
            &["graph"],
            &["trace"],
            &["view"],
            &["summary", "query"],
            &["lib"],
        ],
    },
    CrateLayers {
        source_root: "crates/cli/src/",
        layers: &[
            &["report_summary"],
            &[
                "git",
                "runner",
                "schema_files",
                "plain_text",
                "report_folder",
                "clock",
                "http_request",
                "http_response",
                "analysis_stage",
                "forge_remote",
                "merge_request",
                "report_cache",
                "report_source",
                "recent_projects",
                "user_dirs",
                "extractor_paths",
                "folder_listing",
                "opened_report",
            ],
            &[
                "report",
                "query_command",
                "note_command",
                "context_command",
                "change_listing",
                "repository_failure",
                "saved_report",
                "merge_request_link",
                "analysis_status",
            ],
            &[
                "http_exchange",
                "analyze_arguments",
                "start_state",
                "merge_request_lookup",
            ],
            &["analysis_job"],
            &["start_session"],
            &["serve_command"],
            &["main"],
        ],
    },
    CrateLayers {
        source_root: "xtask/src/",
        layers: &[
            &[
                "violation",
                "source_kind",
                "line_index",
                "verbs",
                "crate_layers",
            ],
            &["parsed_source", "module_layers"],
            &["rules"],
            &["lib", "main"],
        ],
    },
];
