mod support;

use digua_core::query::{
    Mechanism, MechanismBreakReason, MechanismSeed, MechanismStep, build_mechanism,
    build_view_graph_index,
};
use digua_core::schema::{
    ChannelKeySource, ChannelKind, ChannelOperation, ChannelTouch, EdgeKind, EntrypointKind,
    Evidence, ProjectEntry, ProjectStatus, SourceLocation, Symbol, SymbolKind,
};
use digua_core::trace::trace_impact;
use digua_core::view::{ReportExtensions, build_view_data};
use support::{build_edge, build_snapshot, build_typed_entrypoint};

const SYNC_HOOK: &str = "ts:src/useSync.ts:useSync";
const SYNC: &str = "ts:src/sync.ts:syncDrafts";
const SEND: &str = "ts:src/sync.ts:sendDraft";
const SAVE_DRAFT: &str = "ts:src/api.ts:SAVE_DRAFT";
const RESOLVER: &str = "cs:Api:M:Shop.DraftResolver.Save";
const CLEAR: &str = "ts:src/drafts.ts:clearDraft";
const WRITE: &str = "ts:src/drafts.ts:writeDraft";
const SAVE_LOCALLY: &str = "ts:src/editor.ts:saveLocally";
const PAGE: &str = "ts:src/OrderPage.tsx:OrderPage";
const ORDER_READER: &str = "ts:src/orders.ts:readOrderDraft";
const LOCALE: &str = "ts:src/i18n.ts:rememberLocale";
const ONLINE_HOOK: &str = "ts:src/useOnline.ts:useOnline";
const READ_STORED: &str = "ts:src/storage.ts:readStored";
const READ_ANY: &str = "ts:src/storage.ts:readAny";
const DRAFT_TEST: &str = "ts:src/drafts.test.ts:writesDraft";
const DRAFTS: &str = "localStorage:app.*.draft";

fn create_symbol(id: &str) -> Symbol {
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

fn create_touch(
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

fn list_touches() -> Vec<ChannelTouch> {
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

fn build_answer(seeds: &str) -> Mechanism {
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
    .into_iter()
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

    snapshot.channel_touches = list_touches();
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

fn collect_steps(step: &MechanismStep) -> Vec<&MechanismStep> {
    std::iter::once(step)
        .chain(step.next.iter().flat_map(collect_steps))
        .collect()
}

fn find_step<'steps>(steps: &[&'steps MechanismStep], id: &str) -> Option<&'steps MechanismStep> {
    steps.iter().copied().find(|step| step.symbol == id)
}

#[test]
fn a_listener_flows_through_its_handler_to_storage_and_requests() {
    let mechanism = build_answer("kind:connectivity");
    let trigger: Vec<MechanismStep> = mechanism
        .triggers
        .iter()
        .filter(|trigger| trigger.touch.symbol == SYNC_HOOK)
        .flat_map(|trigger| trigger.flows.clone())
        .collect();
    let roots: Vec<&str> = trigger.iter().map(|flow| flow.symbol.as_str()).collect();
    let steps: Vec<&MechanismStep> = trigger.iter().flat_map(collect_steps).collect();
    let clear = find_step(&steps, CLEAR).map(|step| step.stores.len());
    let send = find_step(&steps, SEND).map(|step| step.requests.clone());

    assert_eq!(roots, vec![SYNC]);
    assert_eq!(clear, Some(1));
    assert_eq!(send, Some(vec!["Mutation.saveDraft".to_owned()]));
}

#[test]
fn a_storage_seed_takes_in_keys_that_can_be_the_same_key() {
    let mechanism = build_answer("channel:app.orders");
    let channels: Vec<&str> = mechanism
        .channels
        .iter()
        .map(|channel| channel.channel.as_str())
        .collect();

    assert_eq!(channels, vec![DRAFTS, "localStorage:app.orders.draft"]);
}

#[test]
fn a_writer_is_traced_up_to_the_page_without_its_tests() {
    let mechanism = build_answer("channel:app.*.draft");
    let callers: Vec<String> = mechanism
        .writers
        .iter()
        .flat_map(|writer| collect_steps(&writer.callers))
        .map(|step| step.symbol.clone())
        .collect();

    assert_eq!(callers, vec![WRITE, SAVE_LOCALLY, PAGE]);
}

#[test]
fn breaks_name_library_listeners_and_keys_no_caller_fills_in() {
    let mechanism = build_answer("kind:connectivity symbol:storage.ts");
    let breaks: Vec<(&str, MechanismBreakReason)> = mechanism
        .breaks
        .iter()
        .map(|found| (found.touch.symbol.as_str(), found.reason))
        .collect();

    assert_eq!(
        breaks,
        vec![
            (ONLINE_HOOK, MechanismBreakReason::LibraryListener),
            (READ_ANY, MechanismBreakReason::UnresolvedParameter),
        ]
    );
}

#[test]
fn a_symbol_seed_draws_who_triggers_it_and_what_it_stores() {
    let mechanism = build_answer("symbol:saveLocally");
    let starts: Vec<(Vec<&str>, Vec<&str>)> = mechanism
        .starts
        .iter()
        .map(|start| {
            let upstream = start.callers.next.iter().map(|step| step.symbol.as_str());
            let downstream = start.callees.next.iter().map(|step| step.symbol.as_str());

            (upstream.collect(), downstream.collect())
        })
        .collect();

    assert_eq!(starts, vec![(vec![PAGE], vec![WRITE])]);
}

#[test]
fn tests_that_cover_a_mechanism_file_are_listed() {
    let mechanism = build_answer("channel:app.*.draft");
    let test_paths: Vec<&str> = mechanism
        .tests
        .iter()
        .map(|test| test.path.as_str())
        .collect();

    assert_eq!(test_paths, vec!["src/drafts.test.ts"]);
}
