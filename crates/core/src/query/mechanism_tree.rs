use std::collections::{BTreeMap, BTreeSet};

use crate::query::{MechanismIndex, MechanismStep, TreeDirection};

#[derive(Clone)]
struct Visit {
    node: String,
    parent: Option<String>,
    depth: usize,
}

/// 從 `start` 照方向一層一層找，留下通往命中點的最短路線，組成一棵樹；
/// 命中點最多取方向規定的個數，`is_hit` 拿到的是 symbol 和它離起點幾層。
pub fn walk_mechanism_tree(
    index: &MechanismIndex,
    start: &str,
    direction: TreeDirection,
    is_hit: &dyn Fn(&str, usize) -> bool,
) -> MechanismStep {
    let visits = list_visits(start, index, direction);
    let kept_nodes = collect_kept_nodes(&visits, is_hit, direction.max_hits());
    let children_by_parent = group_children(&visits, &kept_nodes);

    create_step(index, start, &children_by_parent)
}

fn list_visits(start: &str, index: &MechanismIndex, direction: TreeDirection) -> Vec<Visit> {
    let links = index.select_links(direction);
    let mut visits = vec![Visit {
        node: start.to_owned(),
        parent: None,
        depth: 0,
    }];
    let mut seen_nodes = BTreeSet::from([start.to_owned()]);
    let mut cursor = 0;

    while let Some(visit) = visits.get(cursor).cloned() {
        cursor += 1;

        if visit.depth < direction.max_depth() {
            let fresh_visits = list_fresh_visits(&visit, links, &mut seen_nodes);

            visits.extend(fresh_visits);
        }
    }

    visits
}

fn list_fresh_visits(
    visit: &Visit,
    links: &BTreeMap<String, BTreeSet<String>>,
    seen_nodes: &mut BTreeSet<String>,
) -> Vec<Visit> {
    links
        .get(&visit.node)
        .into_iter()
        .flatten()
        .filter(|next| seen_nodes.insert((*next).clone()))
        .map(|next| Visit {
            node: next.clone(),
            parent: Some(visit.node.clone()),
            depth: visit.depth + 1,
        })
        .collect()
}

fn collect_kept_nodes(
    visits: &[Visit],
    is_hit: &dyn Fn(&str, usize) -> bool,
    max_hits: usize,
) -> BTreeSet<String> {
    let parent_by_node: BTreeMap<&str, &str> = visits
        .iter()
        .filter_map(|visit| Some((visit.node.as_str(), visit.parent.as_deref()?)))
        .collect();
    let hits = visits
        .iter()
        .skip(1)
        .filter(|visit| is_hit(&visit.node, visit.depth))
        .take(max_hits);
    let mut kept_nodes = BTreeSet::new();

    for hit in hits {
        mark_ancestors(&mut kept_nodes, &parent_by_node, &hit.node);
    }

    kept_nodes
}

fn mark_ancestors(
    kept_nodes: &mut BTreeSet<String>,
    parent_by_node: &BTreeMap<&str, &str>,
    node: &str,
) {
    let mut current = Some(node);

    while let Some(id) = current {
        if !kept_nodes.insert(id.to_owned()) {
            return;
        }

        current = parent_by_node.get(id).copied();
    }
}

fn group_children(
    visits: &[Visit],
    kept_nodes: &BTreeSet<String>,
) -> BTreeMap<String, Vec<String>> {
    let mut children_by_parent: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let kept_visits = visits
        .iter()
        .filter(|visit| kept_nodes.contains(&visit.node));

    for visit in kept_visits {
        if let Some(parent) = &visit.parent {
            children_by_parent
                .entry(parent.clone())
                .or_default()
                .push(visit.node.clone());
        }
    }

    children_by_parent
}

fn create_step(
    index: &MechanismIndex,
    id: &str,
    children_by_parent: &BTreeMap<String, Vec<String>>,
) -> MechanismStep {
    let next = children_by_parent
        .get(id)
        .into_iter()
        .flatten()
        .map(|child| create_step(index, child, children_by_parent))
        .collect();

    MechanismStep {
        next,
        ..index.describe_step(id)
    }
}
