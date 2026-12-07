use std::collections::{BTreeMap, BTreeSet};

use crate::extension::{
    MemberPlacement, ProjectLookup, SystemClass, SystemEntrypoint, SystemLink, SystemMap,
    SystemModule, SystemProject, SystemUse, SystemUseKind,
};
use crate::link::LinkedRequests;
use crate::schema::{Edge, EdgeKind, EntrypointKind, ExternalCall, Snapshot, Symbol};
use crate::sql::{SqlOperation, parse_table_accesses};

const CLASS_TARGET_PREFIX: &str = "class:";
const TABLE_TARGET_PREFIX: &str = "table:";
const EXTERNAL_TARGET_PREFIX: &str = "external:";
const DATABASE_NAME: &str = "database";
const UNKNOWN_LINE: u32 = u32::MAX;

struct ClassDraft {
    project_index: usize,
    module: String,
    name: String,
    path: String,
    members: BTreeSet<(u32, String)>,
    uses: BTreeSet<SystemUse>,
    member_signatures: BTreeMap<String, String>,
    member_summaries: BTreeMap<String, String>,
}

struct SystemGraph<'snapshot> {
    projects: Vec<ProjectLookup>,
    symbols_by_id: BTreeMap<&'snapshot str, &'snapshot Symbol>,
    edges: Vec<&'snapshot Edge>,
    placements: BTreeMap<String, MemberPlacement>,
}

pub fn build_system_map(
    head: &Snapshot,
    linked_requests: &LinkedRequests,
    external_calls: &[ExternalCall],
    traced_symbols: &BTreeSet<String>,
) -> SystemMap {
    let graph = build_system_graph(head, linked_requests);
    let mut drafts = create_class_drafts(&graph);

    remove_untraced_member_docs(&mut drafts, &graph, traced_symbols);
    add_call_uses(&mut drafts, &graph);
    add_table_uses(&mut drafts, head, &graph);
    add_external_uses(&mut drafts, external_calls, &graph);

    SystemMap {
        links: count_links(&drafts, &graph.projects),
        entrypoints: collect_entrypoints(&graph),
        projects: build_projects(drafts, &graph.projects),
    }
}

fn build_system_graph<'snapshot>(
    head: &'snapshot Snapshot,
    linked_requests: &'snapshot LinkedRequests,
) -> SystemGraph<'snapshot> {
    let projects: Vec<ProjectLookup> = head.projects.iter().map(ProjectLookup::new).collect();
    let symbols_by_id: BTreeMap<&str, &Symbol> = head
        .symbols
        .iter()
        .map(|symbol| (symbol.id.as_str(), symbol))
        .collect();
    let edges: Vec<&Edge> = head.edges.iter().chain(&linked_requests.edges).collect();
    let endpoint_ids = edges
        .iter()
        .flat_map(|edge| [edge.from.as_str(), edge.to.as_str()]);
    let placements = symbols_by_id
        .keys()
        .copied()
        .chain(endpoint_ids)
        .filter(|id| !is_page_route(symbols_by_id.get(id).copied()))
        .filter_map(|id| {
            let placement = MemberPlacement::locate(id, symbols_by_id.get(id).copied(), &projects)?;

            Some((id.to_owned(), placement))
        })
        .collect();

    SystemGraph {
        projects,
        symbols_by_id,
        edges,
        placements,
    }
}

fn is_page_route(symbol: Option<&Symbol>) -> bool {
    symbol
        .and_then(|symbol| symbol.entrypoint.as_ref())
        .is_some_and(|entrypoint| entrypoint.kind == EntrypointKind::Page)
}

fn create_class_drafts(graph: &SystemGraph) -> BTreeMap<String, ClassDraft> {
    let mut drafts: BTreeMap<String, ClassDraft> = BTreeMap::new();

    for (id, placement) in &graph.placements {
        let symbol = graph.symbols_by_id.get(id.as_str()).copied();
        let draft = drafts
            .entry(placement.class_key.clone())
            .or_insert_with(|| create_class_draft(placement));

        add_member(draft, placement, symbol);
    }

    drafts
}

fn create_class_draft(placement: &MemberPlacement) -> ClassDraft {
    ClassDraft {
        project_index: placement.project_index,
        module: placement.module.clone(),
        name: placement.class_name.clone(),
        path: String::new(),
        members: BTreeSet::new(),
        uses: BTreeSet::new(),
        member_signatures: BTreeMap::new(),
        member_summaries: BTreeMap::new(),
    }
}

fn add_member(draft: &mut ClassDraft, placement: &MemberPlacement, symbol: Option<&Symbol>) {
    let start_line = symbol.map_or(UNKNOWN_LINE, |symbol| symbol.location.start_line);

    draft.members.insert((start_line, placement.member.clone()));

    let Some(symbol) = symbol else {
        return;
    };

    if draft.path.is_empty() {
        draft.path.clone_from(&symbol.location.path);
    }

    if let Some(doc) = &symbol.doc {
        let member = &placement.member;

        draft
            .member_signatures
            .extend(doc.signature.clone().map(|text| (member.clone(), text)));
        draft
            .member_summaries
            .extend(doc.summary.clone().map(|text| (member.clone(), text)));
    }
}

fn remove_untraced_member_docs(
    drafts: &mut BTreeMap<String, ClassDraft>,
    graph: &SystemGraph,
    traced_symbols: &BTreeSet<String>,
) {
    let traced_class_keys: BTreeSet<&str> = traced_symbols
        .iter()
        .filter_map(|id| graph.placements.get(id))
        .map(|placement| placement.class_key.as_str())
        .collect();
    let untraced_drafts = drafts
        .iter_mut()
        .filter(|(class_key, _)| !traced_class_keys.contains(class_key.as_str()));

    for (_, draft) in untraced_drafts {
        draft.member_signatures.clear();
        draft.member_summaries.clear();
    }
}

fn add_call_uses(drafts: &mut BTreeMap<String, ClassDraft>, graph: &SystemGraph) {
    for edge in &graph.edges {
        let (Some(source), Some(destination)) = (
            graph.placements.get(&edge.from),
            graph.placements.get(&edge.to),
        ) else {
            continue;
        };

        if source.class_key == destination.class_key {
            continue;
        }

        let kind = if edge.kind == EdgeKind::Requests {
            SystemUseKind::Requests
        } else {
            SystemUseKind::Calls
        };

        push_use(
            drafts,
            source,
            SystemUse {
                target: format!("{CLASS_TARGET_PREFIX}{}", destination.class_key),
                kind,
                member: Some(source.member.clone()),
                target_member: Some(destination.member.clone()),
            },
        );
    }
}

fn add_table_uses(drafts: &mut BTreeMap<String, ClassDraft>, head: &Snapshot, graph: &SystemGraph) {
    for access in &head.db_access {
        let Some(placement) = graph.placements.get(&access.from) else {
            continue;
        };

        for table_access in parse_table_accesses(&access.sql) {
            push_use(
                drafts,
                placement,
                SystemUse {
                    target: format!("{TABLE_TARGET_PREFIX}{}", table_access.table),
                    kind: classify_table_use(table_access.operation),
                    member: Some(placement.member.clone()),
                    target_member: None,
                },
            );
        }
    }
}

fn classify_table_use(operation: SqlOperation) -> SystemUseKind {
    if operation == SqlOperation::Select {
        SystemUseKind::Reads
    } else {
        SystemUseKind::Writes
    }
}

fn add_external_uses(
    drafts: &mut BTreeMap<String, ClassDraft>,
    external_calls: &[ExternalCall],
    graph: &SystemGraph,
) {
    for call in external_calls {
        let Some(placement) = graph.placements.get(&call.from) else {
            continue;
        };

        push_use(
            drafts,
            placement,
            SystemUse {
                target: format!("{EXTERNAL_TARGET_PREFIX}{}", call.service),
                kind: SystemUseKind::Calls,
                member: Some(placement.member.clone()),
                target_member: None,
            },
        );
    }
}

fn push_use(
    drafts: &mut BTreeMap<String, ClassDraft>,
    placement: &MemberPlacement,
    system_use: SystemUse,
) {
    if let Some(draft) = drafts.get_mut(&placement.class_key) {
        draft.uses.insert(system_use);
    }
}

fn collect_entrypoints(graph: &SystemGraph) -> Vec<SystemEntrypoint> {
    let mut entrypoints: Vec<SystemEntrypoint> = graph
        .symbols_by_id
        .values()
        .filter_map(|symbol| {
            let entrypoint = symbol.entrypoint.as_ref()?;
            let placement = find_entrypoint_placement(symbol, entrypoint.kind, graph)?;

            Some(SystemEntrypoint {
                id: format!(
                    "{}:{}",
                    describe_entrypoint_kind(entrypoint.kind),
                    entrypoint.route
                ),
                kind: entrypoint.kind,
                label: entrypoint.route.clone(),
                class: placement.class_key.clone(),
                member: placement.member.clone(),
            })
        })
        .collect();

    entrypoints.sort_by(|left, right| left.id.cmp(&right.id));
    entrypoints.dedup_by(|left, right| left.id == right.id);

    entrypoints
}

fn find_entrypoint_placement<'graph>(
    symbol: &Symbol,
    kind: EntrypointKind,
    graph: &'graph SystemGraph,
) -> Option<&'graph MemberPlacement> {
    if kind != EntrypointKind::Page {
        return graph.placements.get(&symbol.id);
    }

    graph
        .edges
        .iter()
        .filter(|edge| edge.from == symbol.id && edge.kind == EdgeKind::Renders)
        .find_map(|edge| graph.placements.get(&edge.to))
}

fn describe_entrypoint_kind(kind: EntrypointKind) -> &'static str {
    match kind {
        EntrypointKind::Http => "http",
        EntrypointKind::Graphql => "graphql",
        EntrypointKind::Grpc => "grpc",
        EntrypointKind::Job => "job",
        EntrypointKind::Main => "main",
        EntrypointKind::Page => "page",
    }
}

fn count_links(
    drafts: &BTreeMap<String, ClassDraft>,
    projects: &[ProjectLookup],
) -> Vec<SystemLink> {
    let mut counts: BTreeMap<(String, String, SystemUseKind), usize> = BTreeMap::new();

    for draft in drafts.values() {
        count_class_links(&mut counts, draft, drafts, projects);
    }

    counts
        .into_iter()
        .map(|((from, to, kind), count)| SystemLink {
            from,
            to,
            kind,
            count,
        })
        .collect()
}

fn count_class_links(
    counts: &mut BTreeMap<(String, String, SystemUseKind), usize>,
    draft: &ClassDraft,
    drafts: &BTreeMap<String, ClassDraft>,
    projects: &[ProjectLookup],
) {
    let from = &projects[draft.project_index].name;
    let link_targets = draft.uses.iter().filter_map(|system_use| {
        let to = resolve_link_target(&system_use.target, drafts, projects)?;

        (to != *from).then_some((to, system_use.kind))
    });

    for (to, kind) in link_targets {
        *counts.entry((from.clone(), to, kind)).or_default() += 1;
    }
}

fn resolve_link_target(
    target: &str,
    drafts: &BTreeMap<String, ClassDraft>,
    projects: &[ProjectLookup],
) -> Option<String> {
    if let Some(class_key) = target.strip_prefix(CLASS_TARGET_PREFIX) {
        return drafts
            .get(class_key)
            .map(|draft| projects[draft.project_index].name.clone());
    }

    if target.starts_with(TABLE_TARGET_PREFIX) {
        return Some(DATABASE_NAME.to_owned());
    }

    Some(target.to_owned())
}

fn build_projects(
    drafts: BTreeMap<String, ClassDraft>,
    projects: &[ProjectLookup],
) -> Vec<SystemProject> {
    let mut modules_by_project: BTreeMap<usize, BTreeMap<String, Vec<SystemClass>>> =
        BTreeMap::new();

    for (key, draft) in drafts {
        modules_by_project
            .entry(draft.project_index)
            .or_default()
            .entry(draft.module.clone())
            .or_default()
            .push(convert_class(key, draft));
    }

    let mut system_projects: Vec<SystemProject> = modules_by_project
        .into_iter()
        .map(|(project_index, classes_by_module)| {
            let project = &projects[project_index];

            SystemProject {
                name: project.name.clone(),
                path: project.path.clone(),
                region: project.region,
                modules: classes_by_module
                    .into_iter()
                    .map(|(name, classes)| SystemModule { name, classes })
                    .collect(),
            }
        })
        .collect();

    system_projects
        .sort_by(|left, right| (left.region, &left.name).cmp(&(right.region, &right.name)));

    system_projects
}

fn convert_class(key: String, draft: ClassDraft) -> SystemClass {
    let mut members: Vec<String> = Vec::new();

    for (_, member) in draft.members {
        if !members.contains(&member) {
            members.push(member);
        }
    }

    SystemClass {
        key,
        name: draft.name,
        path: draft.path,
        members,
        uses: draft.uses.into_iter().collect(),
        member_signatures: draft.member_signatures,
        member_summaries: draft.member_summaries,
    }
}
