use std::collections::{HashMap, HashSet, VecDeque};

use crate::view::architecture::{PathHop, PathHopKind, RouteEnd, SystemClass, SystemUse};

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
    visited_hops: HashSet<String>,
    queued_trails: VecDeque<Vec<PathHop>>,
    stops_at_requests: bool,
}

impl RouteReach {
    #[must_use]
    pub fn walk(
        starts: Vec<Vec<PathHop>>,
        classes_by_key: &HashMap<&str, &SystemClass>,
        stops_at_requests: bool,
    ) -> Self {
        let mut walk = ReachWalk {
            reach: Self {
                ends: Vec::new(),
                requests: Vec::new(),
            },
            visited_hops: starts
                .iter()
                .filter_map(|start| start.last())
                .map(format_hop_key)
                .collect(),
            queued_trails: starts.into(),
            stops_at_requests,
        };

        walk_queue(&mut walk, classes_by_key);

        walk.reach
    }
}

fn walk_queue(walk: &mut ReachWalk, classes_by_key: &HashMap<&str, &SystemClass>) {
    while walk.visited_hops.len() < VISIT_CAP {
        let Some(trail) = walk.queued_trails.pop_front() else {
            break;
        };

        for hop in list_next_hops(&trail, classes_by_key) {
            add_hop(walk, hop, &trail);
        }
    }
}

#[must_use]
pub fn format_hop_key(hop: &PathHop) -> String {
    match &hop.member {
        Some(member) => format!("{}#{member}", hop.target),
        None => hop.target.clone(),
    }
}

fn add_hop(walk: &mut ReachWalk, hop: PathHop, trail: &[PathHop]) {
    let hop_key = format_hop_key(&hop);

    if is_route_end(&hop) {
        add_end(&mut walk.reach.ends, hop, trail);

        return;
    }

    if walk.stops_at_requests && hop.kind == PathHopKind::Requests {
        add_request(&mut walk.reach.requests, hop_key, hop, trail);

        return;
    }

    if walk.visited_hops.insert(hop_key) {
        walk.queued_trails.push_back(extend_trail(trail, hop));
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

fn list_next_hops(trail: &[PathHop], classes_by_key: &HashMap<&str, &SystemClass>) -> Vec<PathHop> {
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

fn convert_hop(system_use: &SystemUse, classes_by_key: &HashMap<&str, &SystemClass>) -> PathHop {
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
