use digua_core::query::{
    Mechanism, MechanismSeed, MechanismStep, build_mechanism, build_view_graph_index,
};
use digua_core::schema::{
    ChannelKeySource, ChannelKind, ChannelOperation, ChannelTouch, EdgeKind, EntrypointKind,
    Evidence, ProjectEntry, ProjectStatus, SourceLocation, Symbol, SymbolKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};

use crate::support::{build_edge, build_snapshot, build_typed_entrypoint};

pub const SYNC_HOOK: &str = "ts:src/useSync.ts:useSync";

pub const SYNC: &str = "ts:src/sync.ts:syncDrafts";

pub const SEND: &str = "ts:src/sync.ts:sendDraft";

pub const SAVE_DRAFT: &str = "ts:src/api.ts:SAVE_DRAFT";

pub const RESOLVER: &str = "cs:Api:M:Shop.DraftResolver.Save";

pub const CLEAR: &str = "ts:src/drafts.ts:clearDraft";

pub const WRITE: &str = "ts:src/drafts.ts:writeDraft";

pub const SAVE_LOCALLY: &str = "ts:src/editor.ts:saveLocally";

pub const PAGE: &str = "ts:src/OrderPage.tsx:OrderPage";

pub const ORDER_READER: &str = "ts:src/orders.ts:readOrderDraft";

pub const LOCALE: &str = "ts:src/i18n.ts:rememberLocale";

pub const ONLINE_HOOK: &str = "ts:src/useOnline.ts:useOnline";

pub const READ_STORED: &str = "ts:src/storage.ts:readStored";

pub const READ_ANY: &str = "ts:src/storage.ts:readAny";

pub const DRAFT_TEST: &str = "ts:src/drafts.test.ts:writesDraft";

pub const DRAFTS: &str = "localStorage:app.*.draft";

pub fn create_symbol(id: &str) -> Symbol {
    let (path, name) = id
        .trim_start_matches("ts:")
        .split_once(':')
        .unwrap_or((id, id));

    Symbol {
        id: id.to_owned(),
        kind: SymbolKind::Function,
        name: name.to_owned(),
        location: SourceLocation {
            path: path.to_owned(),
            start_line: 1,
            end_line: 9,
        },
        body_hash: "hash".to_owned(),
        entrypoint: None,
        doc: None,
    }
}

pub fn create_touch(
    from: &str,
    (kind, op): (ChannelKind, ChannelOperation),
    channel: &str,
) -> ChannelTouch {
    ChannelTouch {
        from: from.to_owned(),
        kind,
        op,
        api: "localStorage.setItem".to_owned(),
        channel: channel.to_owned(),
        key_source: ChannelKeySource::Template,
        key_function: None,
        via: None,
        handlers: Vec::new(),
        evidence: Some(Evidence {
            path: "src/fixture.ts".to_owned(),
            line: 3,
            touch_lines: Vec::new(),
        }),
    }
}

pub fn list_touches() -> Vec<ChannelTouch> {
    let storage = |op| (ChannelKind::Storage, op);
    let online = (ChannelKind::Connectivity, ChannelOperation::Listen);

    vec![
        ChannelTouch {
            handlers: vec![SYNC.to_owned()],
            ..create_touch(SYNC_HOOK, online, "event:online")
        },
        ChannelTouch {
            key_source: ChannelKeySource::Library,
            ..create_touch(ONLINE_HOOK, online, "event:online")
        },
        create_touch(CLEAR, storage(ChannelOperation::Remove), DRAFTS),
        create_touch(WRITE, storage(ChannelOperation::Write), DRAFTS),
        create_touch(
            ORDER_READER,
            storage(ChannelOperation::Read),
            "localStorage:app.orders.draft",
        ),
        create_touch(
            LOCALE,
            storage(ChannelOperation::Write),
            "localStorage:app.locale",
        ),
        ChannelTouch {
            key_source: ChannelKeySource::Parameter,
            ..create_touch(
                READ_STORED,
                storage(ChannelOperation::Read),
                "localStorage:*",
            )
        },
        ChannelTouch {
            key_source: ChannelKeySource::Parameter,
            ..create_touch(READ_ANY, storage(ChannelOperation::Read), "localStorage:*")
        },
        ChannelTouch {
            key_source: ChannelKeySource::Parameter,
            via: Some(READ_STORED.to_owned()),
            ..create_touch(
                ORDER_READER,
                storage(ChannelOperation::Read),
                "localStorage:app.orders.draft",
            )
        },
    ]
}

pub fn build_answer(seeds: &str) -> Mechanism {
    build_extended_answer(seeds, &[], Vec::new())
}

/// 在原本的草稿範例上多放幾個函式和它們碰到的儲存。
pub fn build_extended_answer(
    seeds: &str,
    extra_symbols: &[&str],
    extra_touches: Vec<ChannelTouch>,
) -> Mechanism {
    let symbols = [
        SYNC_HOOK,
        SYNC,
        SEND,
        SAVE_DRAFT,
        CLEAR,
        WRITE,
        SAVE_LOCALLY,
        PAGE,
        ORDER_READER,
        LOCALE,
        ONLINE_HOOK,
        READ_STORED,
        READ_ANY,
        DRAFT_TEST,
    ]
    .iter()
    .chain(extra_symbols)
    .copied()
    .map(create_symbol)
    .chain([build_typed_entrypoint(
        RESOLVER,
        "Mutation.saveDraft",
        EntrypointKind::Graphql,
    )])
    .collect();
    let edges = vec![
        build_edge(SYNC_HOOK, SYNC, EdgeKind::Calls),
        build_edge(SYNC, SEND, EdgeKind::Calls),
        build_edge(SYNC, CLEAR, EdgeKind::Calls),
        build_edge(SEND, SAVE_DRAFT, EdgeKind::References),
        build_edge(SAVE_DRAFT, RESOLVER, EdgeKind::Requests),
        build_edge(PAGE, SAVE_LOCALLY, EdgeKind::Calls),
        build_edge(SAVE_LOCALLY, WRITE, EdgeKind::Calls),
        build_edge(DRAFT_TEST, WRITE, EdgeKind::Calls),
    ];
    let mut snapshot = build_snapshot(symbols, edges);

    snapshot.channel_touches = list_touches().into_iter().chain(extra_touches).collect();
    snapshot.projects = vec![ProjectEntry {
        path: "tsconfig.json".to_owned(),
        assembly: None,
        status: ProjectStatus::Analyzed,
        reason: None,
        references: Vec::new(),
    }];

    let report = trace_impact(&snapshot, &snapshot);
    let view = build_view_data(&report, (&snapshot, &snapshot), ReportExtensions::default());
    let graph = build_view_graph_index(&view);
    let parsed_seeds: Vec<MechanismSeed> = seeds
        .split_whitespace()
        .filter_map(|seed| MechanismSeed::parse(seed).ok())
        .collect();

    build_mechanism(&view, &graph, &parsed_seeds)
}

pub fn collect_steps(step: &MechanismStep) -> Vec<&MechanismStep> {
    std::iter::once(step)
        .chain(step.next.iter().flat_map(collect_steps))
        .collect()
}
