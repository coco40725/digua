use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet};

use crate::graph::CodeGraph;
use crate::query::{
    Mechanism, MechanismBreak, MechanismBreakReason, MechanismChannel, MechanismIndex,
    MechanismSeed, MechanismStart, MechanismStep, MechanismTest, MechanismTouch, MechanismTrigger,
    MechanismWriter, TreeDirection, build_view_graph_index, find_symbols, is_linked_channel,
    walk_mechanism_tree,
};
use crate::schema::{ChannelKeySource, ChannelKind, ChannelOperation, ChannelTouch};
use crate::view::ViewData;

const LINK_ROUNDS: usize = 2;
const MAX_STARTS: usize = 5;

/// 把空白分開的起點字串解析後長出機制；`digua query mechanism` 和 `digua serve` 都走這裡。
pub fn answer_mechanism(view: &ViewData, seed_text: &str) -> Result<Mechanism, String> {
    let seeds = MechanismSeed::parse_list(seed_text)?;
    let graph = build_view_graph_index(view);

    Ok(build_mechanism(view, &graph, &seeds))
}

/// 從起點長出機制：先對到起點的讀寫點，沿著同一個儲存通道往外找兩輪，
/// 再從監聽的地方往下、從寫入的地方往上追呼叫。
#[must_use]
pub fn build_mechanism(view: &ViewData, graph: &CodeGraph, seeds: &[MechanismSeed]) -> Mechanism {
    let index = MechanismIndex::new(&view.channel_touches, graph);
    let included = select_touches(&index.touches, seeds);
    let mechanism_symbols: BTreeSet<String> =
        included.iter().map(|touch| touch.from.clone()).collect();
    let triggers = list_triggers(&index, &included, &mechanism_symbols);
    let starts = list_starts(&index, graph, seeds);
    let related_symbols = collect_related_symbols(&mechanism_symbols, &starts);

    Mechanism {
        channels: group_channels(&index, &included),
        writers: list_writers(&index, &included),
        breaks: list_breaks(&index, &included),
        tests: list_tests(view, &related_symbols),
        triggers,
        starts,
    }
}

fn select_touches<'touches>(
    touches: &'touches [ChannelTouch],
    seeds: &[MechanismSeed],
) -> Vec<&'touches ChannelTouch> {
    let mut included: BTreeSet<usize> = touches
        .iter()
        .enumerate()
        .filter(|(_, touch)| seeds.iter().any(|seed| seed.is_matching_touch(touch)))
        .map(|(position, _)| position)
        .collect();

    for _ in 0..LINK_ROUNDS {
        let linked = list_linked_positions(touches, &included);

        included.extend(linked);
    }

    included
        .into_iter()
        .filter_map(|position| touches.get(position))
        .collect()
}

fn list_linked_positions(touches: &[ChannelTouch], included: &BTreeSet<usize>) -> Vec<usize> {
    let storage_touches: Vec<&ChannelTouch> = included
        .iter()
        .filter_map(|position| touches.get(*position))
        .filter(|touch| touch.kind == ChannelKind::Storage)
        .collect();

    touches
        .iter()
        .enumerate()
        .filter(|(_, candidate)| {
            candidate.via.is_none()
                && storage_touches
                    .iter()
                    .any(|touch| is_linked_channel(touch, candidate))
        })
        .map(|(position, _)| position)
        .collect()
}

fn group_channels(index: &MechanismIndex, included: &[&ChannelTouch]) -> Vec<MechanismChannel> {
    let mut touches_by_channel: BTreeMap<(ChannelKind, String), Vec<MechanismTouch>> =
        BTreeMap::new();

    for touch in included {
        touches_by_channel
            .entry((touch.kind, touch.channel.clone()))
            .or_default()
            .push(index.describe_touch(touch));
    }

    touches_by_channel
        .into_iter()
        .map(|((kind, channel), mut touches)| {
            touches.sort_by(|left, right| (left.op, &left.name).cmp(&(right.op, &right.name)));

            MechanismChannel {
                kind,
                channel,
                touches,
            }
        })
        .collect()
}

fn list_triggers(
    index: &MechanismIndex,
    included: &[&ChannelTouch],
    mechanism_symbols: &BTreeSet<String>,
) -> Vec<MechanismTrigger> {
    included
        .iter()
        .filter(|touch| matches!(touch.op, ChannelOperation::Listen | ChannelOperation::Check))
        .map(|touch| create_trigger(index, touch, mechanism_symbols))
        .collect()
}

fn create_trigger(
    index: &MechanismIndex,
    touch: &ChannelTouch,
    mechanism_symbols: &BTreeSet<String>,
) -> MechanismTrigger {
    let handler_ids: Vec<&str> = touch
        .handlers
        .iter()
        .map(String::as_str)
        .filter(|id| *id != touch.from && index.has_symbol(id))
        .collect();
    let start_ids = if handler_ids.is_empty() {
        vec![touch.from.as_str()]
    } else {
        handler_ids
    };
    let is_hit = |id: &str, _: usize| index.is_landmark(id) || mechanism_symbols.contains(id);
    let flows = start_ids
        .into_iter()
        .map(|start| walk_mechanism_tree(index, start, TreeDirection::Callees, &is_hit))
        .collect();

    MechanismTrigger {
        touch: index.describe_touch(touch),
        flows,
    }
}

fn list_writers(index: &MechanismIndex, included: &[&ChannelTouch]) -> Vec<MechanismWriter> {
    let mut seen_writes = BTreeSet::new();

    included
        .iter()
        .filter(|touch| {
            touch.kind == ChannelKind::Storage
                && touch.op == ChannelOperation::Write
                && touch.via.is_none()
        })
        .filter(|touch| seen_writes.insert((touch.from.clone(), touch.channel.clone())))
        .map(|touch| MechanismWriter {
            touch: index.describe_touch(touch),
            callers: walk_callers(index, &touch.from),
        })
        .collect()
}

fn walk_callers(index: &MechanismIndex, id: &str) -> MechanismStep {
    let max_depth = TreeDirection::Callers.max_depth();
    let is_hit = |caller: &str, depth: usize| depth >= max_depth || index.is_root(caller);

    walk_mechanism_tree(index, id, TreeDirection::Callers, &is_hit)
}

fn list_starts(
    index: &MechanismIndex,
    graph: &CodeGraph,
    seeds: &[MechanismSeed],
) -> Vec<MechanismStart> {
    let start_ids: Vec<String> = seeds
        .iter()
        .filter_map(MechanismSeed::symbol_text)
        .flat_map(|text| find_symbols(graph, text))
        .map(|found| found.id)
        .filter(|id| index.has_symbol(id))
        .take(MAX_STARTS)
        .collect();
    let is_landmark = |callee: &str, _: usize| index.is_landmark(callee);

    start_ids
        .iter()
        .map(|id| MechanismStart {
            callers: walk_callers(index, id),
            callees: walk_mechanism_tree(index, id, TreeDirection::Callees, &is_landmark),
        })
        .collect()
}

fn list_breaks(index: &MechanismIndex, included: &[&ChannelTouch]) -> Vec<MechanismBreak> {
    included
        .iter()
        .filter_map(|touch| {
            Some(MechanismBreak {
                reason: find_break_reason(index, touch)?,
                touch: index.describe_touch(touch),
            })
        })
        .collect()
}

fn find_break_reason(index: &MechanismIndex, touch: &ChannelTouch) -> Option<MechanismBreakReason> {
    match touch.key_source {
        ChannelKeySource::Library => Some(MechanismBreakReason::LibraryListener),
        ChannelKeySource::Dynamic if touch.channel.contains(':') => {
            Some(MechanismBreakReason::DynamicKey)
        }
        ChannelKeySource::Parameter if touch.via.is_none() && !is_forwarded(index, &touch.from) => {
            Some(MechanismBreakReason::UnresolvedParameter)
        }
        _ => None,
    }
}

fn is_forwarded(index: &MechanismIndex, id: &str) -> bool {
    index
        .touches
        .iter()
        .any(|touch| touch.via.as_deref() == Some(id))
}

fn collect_related_symbols(
    mechanism_symbols: &BTreeSet<String>,
    starts: &[MechanismStart],
) -> BTreeSet<String> {
    let start_symbols = starts.iter().map(|start| start.callees.symbol.clone());

    mechanism_symbols
        .iter()
        .cloned()
        .chain(start_symbols)
        .collect()
}

fn list_tests(view: &ViewData, related_symbols: &BTreeSet<String>) -> Vec<MechanismTest> {
    let Some(architecture) = &view.architecture else {
        return Vec::new();
    };
    let related_cards: BTreeSet<&str> = view
        .nodes
        .iter()
        .filter(|node| related_symbols.contains(&node.id))
        .map(|node| node.card.as_str())
        .collect();
    let test_paths = related_cards
        .iter()
        .filter_map(|card| architecture.test_coverage.tests_by_class.get(*card))
        .flatten()
        .map(|test| test.path.as_str());
    let mut classes_by_path: BTreeMap<&str, usize> = BTreeMap::new();

    for path in test_paths {
        *classes_by_path.entry(path).or_default() += 1;
    }

    let mut tests: Vec<MechanismTest> = classes_by_path
        .into_iter()
        .map(|(path, classes)| MechanismTest {
            path: path.to_owned(),
            classes,
        })
        .collect();

    tests.sort_by_key(|test| Reverse(test.classes));

    tests
}
