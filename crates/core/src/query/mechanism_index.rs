use std::collections::{BTreeMap, BTreeSet};

use crate::graph::CodeGraph;
use crate::query::{MechanismStep, MechanismStore, MechanismTouch, TreeDirection};
use crate::schema::{ChannelKind, ChannelOperation, ChannelTouch, EdgeKind, Symbol};
use crate::view::architecture::is_test_location;

const MOCK_DIRECTORIES: [&str; 2] = ["mock", "mocks"];
const WALKED_EDGES: [EdgeKind; 3] = [EdgeKind::Calls, EdgeKind::Renders, EdgeKind::Implements];

/// 長機制用的索引：正式程式碼裡的通道讀寫點、呼叫的上下游、每個 symbol 送出的 API 請求；
/// 測試和 mock 資料夾不算正式程式碼。
pub struct MechanismIndex {
    pub touches: Vec<ChannelTouch>,
    touch_positions_by_symbol: BTreeMap<String, Vec<usize>>,
    downstream_by_symbol: BTreeMap<String, BTreeSet<String>>,
    upstream_by_symbol: BTreeMap<String, BTreeSet<String>>,
    requests_by_symbol: BTreeMap<String, BTreeSet<String>>,
    symbols_by_id: BTreeMap<String, Symbol>,
    entry_ids: BTreeSet<String>,
    test_ids: BTreeSet<String>,
}

impl MechanismIndex {
    #[must_use]
    pub fn new(touches: &[ChannelTouch], graph: &CodeGraph) -> Self {
        let test_ids: BTreeSet<String> = graph
            .symbols_by_id
            .values()
            .filter(|symbol| is_test_or_mock(&symbol.location.path))
            .map(|symbol| symbol.id.clone())
            .collect();
        let production_touches: Vec<ChannelTouch> = touches
            .iter()
            .filter(|touch| !test_ids.contains(&touch.from) && !is_test_touch(touch))
            .cloned()
            .collect();
        let (downstream_by_symbol, upstream_by_symbol) = group_walked_edges(graph, &test_ids);

        Self {
            touch_positions_by_symbol: group_touch_positions(&production_touches),
            touches: production_touches,
            downstream_by_symbol,
            upstream_by_symbol,
            requests_by_symbol: group_requests(graph),
            symbols_by_id: graph.symbols_by_id.clone(),
            entry_ids: graph.entrypoints_by_id.keys().cloned().collect(),
            test_ids,
        }
    }

    #[must_use]
    pub fn select_links(&self, direction: TreeDirection) -> &BTreeMap<String, BTreeSet<String>> {
        match direction {
            TreeDirection::Callees => &self.downstream_by_symbol,
            TreeDirection::Callers => &self.upstream_by_symbol,
        }
    }

    #[must_use]
    pub fn has_symbol(&self, id: &str) -> bool {
        self.symbols_by_id.contains_key(id) && !self.test_ids.contains(id)
    }

    #[must_use]
    pub fn list_symbol_touches(&self, id: &str) -> Vec<&ChannelTouch> {
        self.touch_positions_by_symbol
            .get(id)
            .into_iter()
            .flatten()
            .filter_map(|position| self.touches.get(*position))
            .collect()
    }

    /// 直接碰到儲存或送出 API 請求的 symbol，機制樹往下長到這裡就算找到東西。
    #[must_use]
    pub fn is_landmark(&self, id: &str) -> bool {
        self.requests_by_symbol.contains_key(id) || !self.list_stores(id).is_empty()
    }

    /// 往上長到這裡就停：沒有人呼叫、是入口、或它自己在監聽事件。
    #[must_use]
    pub fn is_root(&self, id: &str) -> bool {
        let is_listening = self
            .list_symbol_touches(id)
            .iter()
            .any(|touch| touch.op == ChannelOperation::Listen);

        !self.upstream_by_symbol.contains_key(id) || self.entry_ids.contains(id) || is_listening
    }

    #[must_use]
    pub fn describe_step(&self, id: &str) -> MechanismStep {
        MechanismStep {
            symbol: id.to_owned(),
            name: self.describe_name(id),
            location: self.describe_location(id),
            stores: self.list_stores(id),
            requests: self
                .requests_by_symbol
                .get(id)
                .into_iter()
                .flatten()
                .cloned()
                .collect(),
            next: Vec::new(),
        }
    }

    #[must_use]
    pub fn describe_touch(&self, touch: &ChannelTouch) -> MechanismTouch {
        let location = touch
            .evidence
            .as_ref()
            .map(|evidence| format!("{}:{}", evidence.path, evidence.line));

        MechanismTouch {
            symbol: touch.from.clone(),
            name: self.describe_name(&touch.from),
            location: location.or_else(|| self.describe_location(&touch.from)),
            op: touch.op,
            api: touch.api.clone(),
            channel: touch.channel.clone(),
            key_source: touch.key_source,
            key_function: touch.key_function.clone(),
            via: touch.via.clone(),
        }
    }

    fn describe_name(&self, id: &str) -> String {
        let fallback = || id.rsplit(':').next().unwrap_or(id).to_owned();

        self.symbols_by_id
            .get(id)
            .map_or_else(fallback, |symbol| symbol.name.clone())
    }

    fn describe_location(&self, id: &str) -> Option<String> {
        self.symbols_by_id
            .get(id)
            .map(|symbol| format!("{}:{}", symbol.location.path, symbol.location.start_line))
    }

    fn list_stores(&self, id: &str) -> Vec<MechanismStore> {
        let stores: BTreeSet<MechanismStore> = self
            .list_symbol_touches(id)
            .into_iter()
            .filter(|touch| touch.kind == ChannelKind::Storage && touch.via.is_none())
            .map(|touch| MechanismStore {
                op: touch.op,
                channel: touch.channel.clone(),
            })
            .collect();

        stores.into_iter().collect()
    }
}

fn is_test_or_mock(path: &str) -> bool {
    let is_mock = path
        .split('/')
        .any(|segment| MOCK_DIRECTORIES.contains(&segment.to_ascii_lowercase().as_str()));

    is_mock || is_test_location(path)
}

fn is_test_touch(touch: &ChannelTouch) -> bool {
    touch
        .evidence
        .as_ref()
        .is_some_and(|evidence| is_test_or_mock(&evidence.path))
}

fn group_touch_positions(touches: &[ChannelTouch]) -> BTreeMap<String, Vec<usize>> {
    let mut positions_by_symbol: BTreeMap<String, Vec<usize>> = BTreeMap::new();

    for (position, touch) in touches.iter().enumerate() {
        positions_by_symbol
            .entry(touch.from.clone())
            .or_default()
            .push(position);
    }

    positions_by_symbol
}

type LinksBySymbol = BTreeMap<String, BTreeSet<String>>;

fn group_walked_edges(
    graph: &CodeGraph,
    test_ids: &BTreeSet<String>,
) -> (LinksBySymbol, LinksBySymbol) {
    let mut downstream_by_symbol = LinksBySymbol::new();
    let mut upstream_by_symbol = LinksBySymbol::new();
    let walked_edges = graph.edges.iter().filter(|edge| {
        WALKED_EDGES.contains(&edge.kind)
            && !test_ids.contains(&edge.from)
            && !test_ids.contains(&edge.to)
    });

    for edge in walked_edges {
        downstream_by_symbol
            .entry(edge.from.clone())
            .or_default()
            .insert(edge.to.clone());
        upstream_by_symbol
            .entry(edge.to.clone())
            .or_default()
            .insert(edge.from.clone());
    }

    (downstream_by_symbol, upstream_by_symbol)
}

fn group_requests(graph: &CodeGraph) -> LinksBySymbol {
    let mut requests_by_symbol = LinksBySymbol::new();

    for edge in graph
        .edges
        .iter()
        .filter(|edge| edge.kind == EdgeKind::Requests)
    {
        requests_by_symbol
            .entry(edge.from.clone())
            .or_default()
            .insert(describe_request(graph, &edge.to));
    }

    let referenced_requests = list_referenced_requests(graph, &requests_by_symbol);

    for (from, labels) in referenced_requests {
        requests_by_symbol.entry(from).or_default().extend(labels);
    }

    requests_by_symbol
}

fn list_referenced_requests(
    graph: &CodeGraph,
    requests_by_symbol: &LinksBySymbol,
) -> Vec<(String, BTreeSet<String>)> {
    graph
        .edges
        .iter()
        .filter(|edge| edge.kind == EdgeKind::References)
        .filter_map(|edge| Some((edge.from.clone(), requests_by_symbol.get(&edge.to)?.clone())))
        .collect()
}

fn describe_request(graph: &CodeGraph, entry_id: &str) -> String {
    graph
        .entrypoints_by_id
        .get(entry_id)
        .map(|entrypoint| entrypoint.route.clone())
        .filter(|route| !route.is_empty())
        .or_else(|| graph.find_name(entry_id).map(str::to_owned))
        .unwrap_or_else(|| entry_id.to_owned())
}
