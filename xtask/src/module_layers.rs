use crate::crate_layers::CrateLayers;

/// 各 crate 的模組分層；新模組先登記在這裡，決定它放哪一層。
pub const MODULE_LAYERS: &[CrateLayers] = &[
    CrateLayers {
        source_root: "crates/core/src/",
        layers: &[
            &["schema"],
            &["sql", "compare", "link"],
            &["extension"],
            &["impact"],
            &["summary", "query"],
            &["lib"],
        ],
    },
    CrateLayers {
        source_root: "crates/cli/src/",
        layers: &[
            &[
                "git",
                "runner",
                "schema_files",
                "plain_text",
                "report_folder",
                "clock",
                "http_request",
                "http_response",
            ],
            &["report", "query_command", "note_command", "context_command"],
            &["http_exchange"],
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
