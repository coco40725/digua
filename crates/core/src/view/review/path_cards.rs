use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::view::review::CollapseCard;
use crate::view::{CardKind, ViewEdge, ViewGraph, ViewRegion};

/// 一條路徑上的卡：每張卡在第幾層、同區的上下層，以及「只看改動」時一開始就畫的卡。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct PathCards {
    pub depths: BTreeMap<String, usize>,
    pub anchors: Vec<String>,
    pub collapse_cards: Vec<CollapseCard>,
}

struct CardLink {
    source: String,
    target: String,
    off_change: bool,
}

struct RegionLink {
    parent: String,
    child: String,
}

struct CardFacts {
    order: Vec<String>,
    counted: BTreeSet<String>,
    changed: BTreeSet<String>,
    entry_kinds: BTreeMap<String, (CardKind, ViewRegion)>,
}

impl PathCards {
    #[must_use]
    pub fn measure(
        symbol_ids: &[String],
        path_edges: &[&ViewEdge],
        graph: &ViewGraph,
        change_symbols: &BTreeSet<String>,
    ) -> Self {
        let symbol_links = list_symbol_links(path_edges);
        let facts = collect_card_facts(symbol_ids, &symbol_links, graph, change_symbols);
        let card_links = collect_card_links(&symbol_links, graph);
        let region_links = list_region_links(&facts, &card_links);
        let depths = measure_depths(&facts, &region_links);
        let anchors = list_anchors(&facts, &card_links, &depths);
        let collapse_cards = list_collapse_cards(&facts, &region_links);

        Self {
            depths,
            anchors,
            collapse_cards,
        }
    }
}

fn list_symbol_links<'edge>(path_edges: &[&'edge ViewEdge]) -> Vec<&'edge ViewEdge> {
    let mut seen_pairs: BTreeSet<(&str, &str)> = BTreeSet::new();

    path_edges
        .iter()
        .copied()
        .filter(|edge| seen_pairs.insert((edge.from.as_str(), edge.to.as_str())))
        .collect()
}

fn find_card_key(id: &str, graph: &ViewGraph) -> String {
    graph
        .find_node(id)
        .map_or_else(|| id.to_owned(), |node| node.card.clone())
}

fn collect_card_facts(
    symbol_ids: &[String],
    symbol_links: &[&ViewEdge],
    graph: &ViewGraph,
    change_symbols: &BTreeSet<String>,
) -> CardFacts {
    let link_ends = symbol_links
        .iter()
        .flat_map(|edge| [edge.from.clone(), edge.to.clone()]);
    let shown_symbols: Vec<String> = symbol_ids.iter().cloned().chain(link_ends).collect();
    let mut facts = CardFacts {
        order: Vec::new(),
        counted: BTreeSet::new(),
        changed: BTreeSet::new(),
        entry_kinds: BTreeMap::new(),
    };

    for symbol_id in &shown_symbols {
        add_card_fact(&mut facts, symbol_id, graph, change_symbols);
    }

    facts
}

fn add_card_fact(
    facts: &mut CardFacts,
    symbol_id: &str,
    graph: &ViewGraph,
    change_symbols: &BTreeSet<String>,
) {
    let card_key = find_card_key(symbol_id, graph);
    let Some(card) = graph.find_card(&card_key) else {
        return;
    };
    let is_grouped = matches!(
        card.kind,
        CardKind::Class | CardKind::Interface | CardKind::File
    );

    if !facts.entry_kinds.contains_key(&card_key) {
        facts.order.push(card_key.clone());
        facts
            .entry_kinds
            .insert(card_key.clone(), (card.kind, card.region));
    }

    if is_depth_region(card.region) && card.kind != CardKind::Page {
        facts.counted.insert(card_key.clone());
    }

    if is_grouped && change_symbols.contains(symbol_id) {
        facts.changed.insert(card_key);
    }
}

fn is_depth_region(region: ViewRegion) -> bool {
    matches!(region, ViewRegion::Frontend | ViewRegion::Backend)
}

fn collect_card_links(symbol_links: &[&ViewEdge], graph: &ViewGraph) -> Vec<CardLink> {
    let mut card_links: Vec<CardLink> = Vec::new();

    for edge in symbol_links {
        let source = find_card_key(&edge.from, graph);
        let target = find_card_key(&edge.to, graph);

        if source == target {
            continue;
        }

        match card_links
            .iter_mut()
            .find(|link| link.source == source && link.target == target)
        {
            Some(known) => known.off_change = known.off_change && edge.off_change,
            None => card_links.push(CardLink {
                source,
                target,
                off_change: edge.off_change,
            }),
        }
    }

    card_links
}

fn list_region_links(facts: &CardFacts, card_links: &[CardLink]) -> Vec<RegionLink> {
    card_links
        .iter()
        .filter(|link| facts.counted.contains(&link.target) && is_same_region(link, facts))
        .map(|link| RegionLink {
            parent: link.source.clone(),
            child: link.target.clone(),
        })
        .collect()
}

fn is_same_region(link: &CardLink, facts: &CardFacts) -> bool {
    let source_region = facts
        .entry_kinds
        .get(&link.source)
        .map(|(_, region)| region);
    let target_region = facts
        .entry_kinds
        .get(&link.target)
        .map(|(_, region)| region);

    source_region == target_region
}

fn map_region_children(region_links: &[RegionLink]) -> BTreeMap<String, Vec<String>> {
    let mut children_by_card: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for link in region_links {
        children_by_card
            .entry(link.parent.clone())
            .or_default()
            .push(link.child.clone());
    }

    children_by_card
}

fn map_region_parents(region_links: &[RegionLink]) -> BTreeMap<String, Vec<String>> {
    let mut parents_by_card: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for link in region_links {
        parents_by_card
            .entry(link.child.clone())
            .or_default()
            .push(link.parent.clone());
    }

    parents_by_card
}

fn measure_depths(facts: &CardFacts, region_links: &[RegionLink]) -> BTreeMap<String, usize> {
    let children_by_card = map_region_children(region_links);
    let counted_parents: BTreeSet<&String> = children_by_card
        .iter()
        .filter(|(parent, _)| facts.counted.contains(*parent))
        .flat_map(|(_, children)| children)
        .collect();
    let roots: Vec<String> = facts
        .order
        .iter()
        .filter(|card| facts.counted.contains(*card) && !counted_parents.contains(card))
        .cloned()
        .collect();
    let mut depths: BTreeMap<String, usize> = BTreeMap::new();

    walk_depths(&roots, &children_by_card, &mut depths);

    let unreached: Vec<String> = facts
        .order
        .iter()
        .filter(|card| facts.counted.contains(*card) && !depths.contains_key(*card))
        .cloned()
        .collect();

    walk_depths(&unreached, &children_by_card, &mut depths);

    depths
}

fn walk_depths(
    starts: &[String],
    children_by_card: &BTreeMap<String, Vec<String>>,
    depths: &mut BTreeMap<String, usize>,
) {
    let mut queue: VecDeque<String> = starts.iter().cloned().collect();

    for start in starts {
        depths.insert(start.clone(), 0);
    }

    while let Some(current) = queue.pop_front() {
        let next_depth = depths.get(&current).copied().unwrap_or_default() + 1;
        let children = children_by_card
            .get(&current)
            .map_or(&[][..], Vec::as_slice);

        let unvisited: Vec<&String> = children
            .iter()
            .filter(|child| !depths.contains_key(*child))
            .collect();

        for child in unvisited {
            depths.insert(child.clone(), next_depth);
            queue.push_back(child.clone());
        }
    }
}

fn list_collapse_cards(facts: &CardFacts, region_links: &[RegionLink]) -> Vec<CollapseCard> {
    let children_by_card = map_region_children(region_links);
    let parents_by_card = map_region_parents(region_links);
    let linked_cards: Vec<String> = facts
        .order
        .iter()
        .filter(|card| children_by_card.contains_key(*card) || parents_by_card.contains_key(*card))
        .cloned()
        .collect();
    let roots: Vec<String> = linked_cards
        .iter()
        .filter(|card| !parents_by_card.contains_key(*card))
        .cloned()
        .collect();
    let mut collapse_order = list_reached(&roots, &children_by_card);
    let unreached: Vec<String> = linked_cards
        .into_iter()
        .filter(|card| !collapse_order.contains(card))
        .collect();

    collapse_order.extend(unreached);

    collapse_order
        .into_iter()
        .map(|card| CollapseCard {
            parents: parents_by_card.get(&card).cloned().unwrap_or_default(),
            children: children_by_card.get(&card).cloned().unwrap_or_default(),
            card,
        })
        .collect()
}

fn list_reached(
    starts: &[String],
    children_by_card: &BTreeMap<String, Vec<String>>,
) -> Vec<String> {
    let mut reached: Vec<String> = starts.to_vec();
    let mut next_index = 0;

    while let Some(current) = reached.get(next_index) {
        let unvisited: Vec<String> = children_by_card
            .get(current)
            .map_or(&[][..], Vec::as_slice)
            .iter()
            .filter(|child| !reached.contains(child))
            .cloned()
            .collect();

        reached.extend(unvisited);
        next_index += 1;
    }

    reached
}

fn list_anchors(
    facts: &CardFacts,
    card_links: &[CardLink],
    depths: &BTreeMap<String, usize>,
) -> Vec<String> {
    let changed: Vec<String> = facts
        .order
        .iter()
        .filter(|card| facts.changed.contains(*card) && facts.counted.contains(*card))
        .cloned()
        .collect();
    let upstream = walk_linked(&changed, card_links, false);
    let downstream = walk_linked(&changed, card_links, true);

    facts
        .order
        .iter()
        .filter(|card| {
            let is_reached = upstream.contains(*card) || downstream.contains(*card);

            (is_reached && is_entry_card(card, facts, depths))
                || (downstream.contains(*card) && is_end_card(card, facts))
        })
        .cloned()
        .collect()
}

fn walk_linked(
    starts: &[String],
    card_links: &[CardLink],
    is_downstream: bool,
) -> BTreeSet<String> {
    let mut reached: BTreeSet<String> = starts.iter().cloned().collect();
    let mut queue: VecDeque<String> = starts.iter().cloned().collect();

    while let Some(current) = queue.pop_front() {
        let next_cards = list_linked(&current, card_links, is_downstream);
        let unvisited: Vec<String> = next_cards
            .into_iter()
            .filter(|next_card| reached.insert(next_card.clone()))
            .collect();

        queue.extend(unvisited);
    }

    reached
}

fn list_linked(current: &str, card_links: &[CardLink], is_downstream: bool) -> Vec<String> {
    card_links
        .iter()
        .filter_map(|link| {
            if is_downstream {
                (link.source == current && !link.off_change).then(|| link.target.clone())
            } else {
                (link.target == current).then(|| link.source.clone())
            }
        })
        .collect()
}

fn is_entry_card(card: &str, facts: &CardFacts, depths: &BTreeMap<String, usize>) -> bool {
    match facts.entry_kinds.get(card) {
        Some((CardKind::Page, _)) => true,
        Some((_, ViewRegion::Backend)) => depths.get(card) == Some(&0),
        _ => false,
    }
}

fn is_end_card(card: &str, facts: &CardFacts) -> bool {
    facts
        .entry_kinds
        .get(card)
        .is_some_and(|(_, region)| matches!(region, ViewRegion::Database | ViewRegion::External))
}
