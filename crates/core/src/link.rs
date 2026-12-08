mod linked_requests;
mod nested_fields;

pub use linked_requests::LinkedRequests;

use std::collections::BTreeMap;

use crate::schema::{
    Edge, EdgeKind, EdgeResolution, EntrypointKind, ExternalCall, ExternalCallKind,
    ExtractorIdentity, GraphqlOperation, OutboundRequest, RequestTarget, Snapshot,
};

const WILDCARD_SEGMENT: &str = "*";
const ANY_METHOD: &str = "ANY";
const GRAPHQL_TRANSPORT_SEGMENT: &str = "graphql";
const ROOT_TYPE_NAMES: [&str; 3] = ["Query", "Mutation", "Subscription"];
const URL_SCHEME_SEPARATOR: &str = "://";
const ROOT_PATH: &str = "/";

struct HttpRoute {
    id: String,
    method: String,
    segments: Vec<String>,
}

struct EntrypointIndex {
    graphql_ids_by_field: BTreeMap<String, Vec<String>>,
    nested_ids_by_field: BTreeMap<String, Vec<String>>,
    returns_by_field: BTreeMap<String, String>,
    http_routes: Vec<HttpRoute>,
}

#[must_use]
pub fn merge_snapshots(revision: &str, snapshots: Vec<Snapshot>) -> Snapshot {
    let identities: Vec<&ExtractorIdentity> = snapshots
        .iter()
        .map(|snapshot| &snapshot.extractor)
        .collect();
    let extractor = ExtractorIdentity {
        id: compose_identity_part(&identities, |identity| &identity.id),
        version: compose_identity_part(&identities, |identity| &identity.version),
    };
    let mut merged = Snapshot {
        schema_version: 1,
        revision: revision.to_owned(),
        extractor,
        projects: Vec::new(),
        symbols: Vec::new(),
        edges: Vec::new(),
        db_access: Vec::new(),
        unresolved: Vec::new(),
        outbound_requests: Vec::new(),
        external_calls: Vec::new(),
        schema_tables: Vec::new(),
        graphql_fields: Vec::new(),
        database_kinds: Vec::new(),
    };

    for snapshot in snapshots {
        extend_snapshot(&mut merged, snapshot);
    }

    merged
}

#[must_use]
pub fn link_requests(snapshot: &Snapshot) -> LinkedRequests {
    let index = build_entrypoint_index(snapshot);
    let mut linked = LinkedRequests::default();

    for request in &snapshot.outbound_requests {
        let is_external = is_external_request(request, snapshot);
        let counted_matches = match_request(request, &index)
            .into_iter()
            .filter(|(_, entrypoint_ids)| !(is_external && entrypoint_ids.is_empty()));

        for (target, entrypoint_ids) in counted_matches {
            add_matches(&mut linked, request, &target, &entrypoint_ids);
        }

        for entrypoint_id in nested_fields::match_nested_fields(request, &index) {
            push_request_edge(&mut linked, request, &entrypoint_id);
        }
    }

    linked
}

fn is_external_request(request: &OutboundRequest, snapshot: &Snapshot) -> bool {
    snapshot
        .external_calls
        .iter()
        .any(|call| is_same_http_call(request, call))
}

#[must_use]
pub fn is_same_http_call(request: &OutboundRequest, call: &ExternalCall) -> bool {
    let RequestTarget::Http { method, path } = &request.target else {
        return false;
    };

    split_http_target(call).is_some_and(|(call_method, call_path)| {
        request.from == call.from && method.eq_ignore_ascii_case(call_method) && path == call_path
    })
}

fn split_http_target(call: &ExternalCall) -> Option<(&str, &str)> {
    if call.kind != ExternalCallKind::Http {
        return None;
    }

    let (method, url) = call.target.split_once(' ')?;
    let (_, host_and_path) = url.split_once(URL_SCHEME_SEPARATOR)?;
    let path = host_and_path
        .find('/')
        .map_or(ROOT_PATH, |slash_index| &host_and_path[slash_index..]);

    Some((method, path))
}

fn compose_identity_part(
    identities: &[&ExtractorIdentity],
    read_part: impl Fn(&ExtractorIdentity) -> &String,
) -> String {
    let parts: Vec<&str> = identities
        .iter()
        .map(|identity| read_part(identity).as_str())
        .collect();

    parts.join("+")
}

fn extend_snapshot(merged: &mut Snapshot, snapshot: Snapshot) {
    merged.projects.extend(snapshot.projects);
    merged.symbols.extend(snapshot.symbols);
    merged.edges.extend(snapshot.edges);
    merged.db_access.extend(snapshot.db_access);
    merged.unresolved.extend(snapshot.unresolved);
    merged.outbound_requests.extend(snapshot.outbound_requests);
    merged.external_calls.extend(snapshot.external_calls);
    merged.schema_tables.extend(snapshot.schema_tables);
    merged.graphql_fields.extend(snapshot.graphql_fields);
    merged.database_kinds.extend(snapshot.database_kinds);
}

fn build_entrypoint_index(snapshot: &Snapshot) -> EntrypointIndex {
    let mut index = EntrypointIndex {
        graphql_ids_by_field: BTreeMap::new(),
        nested_ids_by_field: BTreeMap::new(),
        returns_by_field: snapshot
            .graphql_fields
            .iter()
            .map(|field| {
                (
                    format!("{}.{}", field.owner, field.name),
                    field.returns.clone(),
                )
            })
            .collect(),
        http_routes: Vec::new(),
    };

    for symbol in &snapshot.symbols {
        let Some(entrypoint) = &symbol.entrypoint else {
            continue;
        };

        match entrypoint.kind {
            EntrypointKind::Graphql => {
                add_graphql_entrypoint(&mut index, &symbol.id, &entrypoint.route);
            }
            EntrypointKind::Http => index
                .http_routes
                .extend(parse_http_route(&symbol.id, &entrypoint.route)),
            _ => {}
        }
    }

    index
}

fn add_graphql_entrypoint(index: &mut EntrypointIndex, id: &str, route: &str) {
    index
        .graphql_ids_by_field
        .entry(route.to_owned())
        .or_default()
        .push(id.to_owned());

    if let Some((type_name, field_name)) = route.split_once('.')
        && !ROOT_TYPE_NAMES.contains(&type_name)
    {
        index
            .nested_ids_by_field
            .entry(field_name.to_owned())
            .or_default()
            .push(id.to_owned());
    }
}

fn parse_http_route(id: &str, route: &str) -> Option<HttpRoute> {
    let (method, path) = route.split_once(' ')?;

    if !path.starts_with('/') {
        return None;
    }

    Some(HttpRoute {
        id: id.to_owned(),
        method: method.to_ascii_uppercase(),
        segments: split_path(path),
    })
}

fn match_request(request: &OutboundRequest, index: &EntrypointIndex) -> Vec<(String, Vec<String>)> {
    match &request.target {
        RequestTarget::Graphql {
            operation,
            root_fields,
            ..
        } => root_fields
            .iter()
            .map(|field| {
                let route = format!("{}.{field}", describe_root_type(*operation));
                let entrypoint_ids = index
                    .graphql_ids_by_field
                    .get(&route)
                    .cloned()
                    .unwrap_or_default();

                (route, entrypoint_ids)
            })
            .collect(),
        RequestTarget::Http { path, .. } if is_graphql_transport(path) => Vec::new(),
        RequestTarget::Http { method, path } => {
            let target = format!("{method} {path}");

            vec![(target, match_http_routes(method, path, &index.http_routes))]
        }
    }
}

fn match_http_routes(method: &str, path: &str, routes: &[HttpRoute]) -> Vec<String> {
    let request_method = method.to_ascii_uppercase();
    let request_segments = split_path(path);

    routes
        .iter()
        .filter(|route| is_method_matching(&request_method, &route.method))
        .filter(|route| is_path_matching(&request_segments, &route.segments))
        .map(|route| route.id.clone())
        .collect()
}

fn is_graphql_transport(path: &str) -> bool {
    path.rsplit('/')
        .next()
        .is_some_and(|segment| segment.eq_ignore_ascii_case(GRAPHQL_TRANSPORT_SEGMENT))
}

fn add_matches(
    linked: &mut LinkedRequests,
    request: &OutboundRequest,
    target: &str,
    entrypoint_ids: &[String],
) {
    if request.speculative && entrypoint_ids.is_empty() {
        return;
    }

    linked.target_count += 1;

    if entrypoint_ids.is_empty() {
        linked.unmatched_targets.push(target.to_owned());
    } else {
        linked.matched_requests.push(request.clone());
    }

    for entrypoint_id in entrypoint_ids {
        push_request_edge(linked, request, entrypoint_id);
    }
}

fn push_request_edge(linked: &mut LinkedRequests, request: &OutboundRequest, entrypoint_id: &str) {
    linked.edges.push(Edge {
        from: request.from.clone(),
        to: entrypoint_id.to_owned(),
        kind: EdgeKind::Requests,
        resolution: EdgeResolution::Exact,
        evidence: request.evidence.clone(),
    });
}

fn describe_root_type(operation: GraphqlOperation) -> &'static str {
    match operation {
        GraphqlOperation::Query => "Query",
        GraphqlOperation::Mutation => "Mutation",
        GraphqlOperation::Subscription => "Subscription",
    }
}

fn is_method_matching(request_method: &str, route_method: &str) -> bool {
    request_method == WILDCARD_SEGMENT
        || route_method == ANY_METHOD
        || request_method == route_method
}

fn is_path_matching(request_segments: &[String], route_segments: &[String]) -> bool {
    let without_unknown_base = match request_segments.split_first() {
        Some((first, rest)) if first == WILDCARD_SEGMENT => rest,
        _ => request_segments,
    };

    [request_segments, without_unknown_base]
        .iter()
        .any(|candidate| is_prefixed_match(candidate, route_segments))
}

fn is_prefixed_match(request_segments: &[String], route_segments: &[String]) -> bool {
    if is_segment_list_match(request_segments, route_segments) {
        return true;
    }

    request_segments
        .split_first()
        .is_some_and(|(_, rest)| is_segment_list_match(rest, route_segments))
}

fn is_segment_list_match(request_segments: &[String], route_segments: &[String]) -> bool {
    let has_literal_segment = request_segments
        .iter()
        .any(|segment| segment != WILDCARD_SEGMENT);

    has_literal_segment && is_aligned_match(request_segments, route_segments)
}

fn is_aligned_match(request_segments: &[String], route_segments: &[String]) -> bool {
    if let Some(catch_all_index) = route_segments
        .iter()
        .position(|segment| is_catch_all(segment))
    {
        return request_segments.len() >= catch_all_index
            && is_segment_list_match(
                &request_segments[..catch_all_index],
                &route_segments[..catch_all_index],
            );
    }

    request_segments.len() == route_segments.len()
        && request_segments
            .iter()
            .zip(route_segments)
            .all(|(request_segment, route_segment)| {
                is_segment_matching(request_segment, route_segment)
            })
}

fn is_segment_matching(request_segment: &str, route_segment: &str) -> bool {
    request_segment == WILDCARD_SEGMENT
        || route_segment.starts_with('{')
        || request_segment.eq_ignore_ascii_case(route_segment)
}

fn is_catch_all(route_segment: &str) -> bool {
    route_segment.starts_with("{*")
}

fn split_path(path: &str) -> Vec<String> {
    path.split('/')
        .filter(|segment| !segment.is_empty())
        .map(str::to_owned)
        .collect()
}
