use std::collections::{HashMap, HashSet, VecDeque};

use crate::view::architecture::{
    CallMap, HeldStatements, PathHop, PathHopKind, RouteEnd, SystemClass, SystemUse,
};

const CLASS_TARGET_PREFIX: &str = "class:";
const TABLE_TARGET_PREFIX: &str = "table:";
const EXTERNAL_TARGET_PREFIX: &str = "external:";
const VISIT_CAP: usize = 4000;

/// 從起點沿著方法一層一層往外走到的終點（表、外部服務）和打出去的 API，各自帶著第一次走到它的路線。
pub struct RouteReach {
    pub ends: Vec<(RouteEnd, Vec<PathHop>)>,
    pub requests: Vec<(String, Vec<PathHop>)>,
}

struct ReachWalk {
    reach: RouteReach,
    written_hops: HashSet<String>,
    mapped_tables: Vec<(String, String)>,
    change_trails: Vec<Vec<PathHop>>,
    has_save: bool,
    visited_hops: HashSet<String>,
    queued_trails: VecDeque<Vec<PathHop>>,
    stops_at_requests: bool,
}

impl RouteReach {
    #[must_use]
    pub fn walk(starts: Vec<Vec<PathHop>>, call_map: &CallMap, stops_at_requests: bool) -> Self {
        let mut walk = ReachWalk {
            reach: Self {
                ends: Vec::new(),
                requests: Vec::new(),
            },
            written_hops: HashSet::new(),
            mapped_tables: Vec::new(),
            change_trails: Vec::new(),
            has_save: false,
            visited_hops: starts
                .iter()
                .filter_map(|start| start.last())
                .map(format_hop_key)
                .collect(),
            queued_trails: starts.into(),
            stops_at_requests,
        };

        walk_queue(&mut walk, call_map);
        add_saved_changes(&mut walk, call_map);
        mark_mapped_writes(&mut walk);

        walk.reach
    }
}

fn walk_queue(walk: &mut ReachWalk, call_map: &CallMap) {
    while walk.visited_hops.len() < VISIT_CAP {
        let Some(trail) = walk.queued_trails.pop_front() else {
            break;
        };

        record_changes(walk, &trail, call_map);

        for hop in list_next_hops(&trail, &call_map.classes_by_key) {
            add_hop(walk, hop, &trail, &call_map.held_statements);
        }
    }
}

fn record_changes(walk: &mut ReachWalk, trail: &[PathHop], call_map: &CallMap) {
    let Some(hop_key) = trail.last().map(format_hop_key) else {
        return;
    };

    walk.has_save |= call_map.saving_members.contains(&hop_key);

    if call_map.changed_tables_by_member.contains_key(&hop_key) {
        walk.change_trails.push(trail.to_vec());
    }
}

fn add_saved_changes(walk: &mut ReachWalk, call_map: &CallMap) {
    if !walk.has_save {
        return;
    }

    for trail in std::mem::take(&mut walk.change_trails) {
        for hop in list_change_hops(&trail, call_map) {
            add_end(&mut walk.reach.ends, hop, &trail);
        }
    }
}

fn list_change_hops(trail: &[PathHop], call_map: &CallMap) -> Vec<PathHop> {
    trail
        .last()
        .map(format_hop_key)
        .and_then(|hop_key| call_map.changed_tables_by_member.get(&hop_key))
        .into_iter()
        .flatten()
        .map(|table| PathHop {
            target: format!("{TABLE_TARGET_PREFIX}{table}"),
            member: None,
            name: table.clone(),
            kind: PathHopKind::Writes,
        })
        .collect()
}

fn mark_mapped_writes(walk: &mut ReachWalk) {
    let written_tables: HashSet<&str> = walk
        .mapped_tables
        .iter()
        .filter(|(hop_key, _)| walk.written_hops.contains(hop_key))
        .map(|(_, table)| table.as_str())
        .collect();

    for (end, _) in &mut walk.reach.ends {
        end.writes |= written_tables.contains(end.target.as_str());
    }
}

#[must_use]
pub fn format_hop_key(hop: &PathHop) -> String {
    match &hop.member {
        Some(member) => format!("{}#{member}", hop.target),
        None => hop.target.clone(),
    }
}

fn add_hop(
    walk: &mut ReachWalk,
    hop: PathHop,
    trail: &[PathHop],
    held_statements: &HeldStatements,
) {
    let hop_key = format_hop_key(&hop);

    if !is_sent(&hop, trail, held_statements) {
        return;
    }

    if hop.kind == PathHopKind::Writes {
        walk.written_hops.insert(hop_key.clone());
    }

    if is_route_end(&hop) {
        record_mapping(walk, &hop, trail);
        add_end(&mut walk.reach.ends, hop, trail);

        return;
    }

    if walk.stops_at_requests && hop.kind == PathHopKind::Requests {
        add_request(&mut walk.reach.requests, hop_key, hop, trail);

        return;
    }

    let visit_key = format_visit_key(&hop, trail, held_statements);

    if walk.visited_hops.insert(visit_key) {
        walk.queued_trails.push_back(extend_trail(trail, hop));
    }
}

fn is_sent(hop: &PathHop, trail: &[PathHop], held_statements: &HeldStatements) -> bool {
    let Some(sender) = trail.last() else {
        return true;
    };
    let member_use = (format_hop_key(sender), hop.target.clone());
    let holder = find_holder(sender, trail, held_statements);

    held_statements.is_reachable(&member_use, holder)
}

fn format_visit_key(hop: &PathHop, trail: &[PathHop], held_statements: &HeldStatements) -> String {
    let hop_key = format_hop_key(hop);

    match find_holder(hop, trail, held_statements) {
        Some(holder) => format!("{hop_key}@{holder}"),
        None => hop_key,
    }
}

fn find_holder<'trail>(
    hop: &PathHop,
    trail: &'trail [PathHop],
    held_statements: &HeldStatements,
) -> Option<&'trail str> {
    let shared_class = hop.target.strip_prefix(CLASS_TARGET_PREFIX)?;
    let trail_classes = trail
        .iter()
        .filter_map(|trail_hop| trail_hop.target.strip_prefix(CLASS_TARGET_PREFIX));

    held_statements.find_holder(shared_class, trail_classes)
}

fn record_mapping(walk: &mut ReachWalk, hop: &PathHop, trail: &[PathHop]) {
    if let (PathHopKind::Maps, Some(db_set_hop)) = (hop.kind, trail.last()) {
        walk.mapped_tables
            .push((format_hop_key(db_set_hop), hop.target.clone()));
    }
}

fn is_route_end(hop: &PathHop) -> bool {
    hop.target.starts_with(TABLE_TARGET_PREFIX) || hop.target.starts_with(EXTERNAL_TARGET_PREFIX)
}

fn add_end(ends: &mut Vec<(RouteEnd, Vec<PathHop>)>, hop: PathHop, trail: &[PathHop]) {
    let writes = hop.kind == PathHopKind::Writes;

    if let Some((known_end, _)) = ends.iter_mut().find(|(end, _)| end.target == hop.target) {
        known_end.writes = known_end.writes || writes;
        known_end.name.clone_from(&hop.name);

        return;
    }

    let end = RouteEnd {
        target: hop.target.clone(),
        name: hop.name.clone(),
        writes,
        is_table: hop.target.starts_with(TABLE_TARGET_PREFIX),
    };

    ends.push((end, extend_trail(trail, hop)));
}

fn add_request(
    requests: &mut Vec<(String, Vec<PathHop>)>,
    hop_key: String,
    hop: PathHop,
    trail: &[PathHop],
) {
    if requests.iter().any(|(known_key, _)| *known_key == hop_key) {
        return;
    }

    requests.push((hop_key, extend_trail(trail, hop)));
}

fn extend_trail(trail: &[PathHop], hop: PathHop) -> Vec<PathHop> {
    let mut extended_trail = trail.to_vec();

    extended_trail.push(hop);

    extended_trail
}

fn list_next_hops(
    trail: &[PathHop],
    classes_by_key: &HashMap<String, SystemClass>,
) -> Vec<PathHop> {
    let Some(last_hop) = trail.last() else {
        return Vec::new();
    };
    let Some(class_key) = last_hop.target.strip_prefix(CLASS_TARGET_PREFIX) else {
        return Vec::new();
    };
    let Some(class) = classes_by_key.get(class_key) else {
        return Vec::new();
    };

    class
        .uses
        .iter()
        .filter(|system_use| last_hop.member.is_some() && system_use.member == last_hop.member)
        .map(|system_use| convert_hop(system_use, classes_by_key))
        .collect()
}

fn convert_hop(system_use: &SystemUse, classes_by_key: &HashMap<String, SystemClass>) -> PathHop {
    let Some(class_key) = system_use.target.strip_prefix(CLASS_TARGET_PREFIX) else {
        return PathHop {
            target: system_use.target.clone(),
            member: None,
            name: describe_target_name(&system_use.target),
            kind: system_use.kind.into(),
        };
    };
    let class_name = classes_by_key
        .get(class_key)
        .map(|class| class.name.clone());
    let name = system_use
        .target_member
        .clone()
        .or(class_name)
        .unwrap_or_else(|| system_use.target.clone());

    PathHop {
        target: system_use.target.clone(),
        member: system_use.target_member.clone(),
        name,
        kind: system_use.kind.into(),
    }
}

fn describe_target_name(target: &str) -> String {
    target
        .split_once(':')
        .map_or(target, |(_, name)| name)
        .to_owned()
}
