use std::collections::{BTreeMap, BTreeSet};

use crate::link::LinkedRequests;
use crate::schema::{
    Dispatch, EdgeKind, EdgeResolution, Snapshot, Symbol, SymbolKind, TypeDeclaration,
};
use crate::view::architecture::{
    ClassKind, MemberPlacement, ProjectLookup, SystemClass, SystemGraph, SystemMap, SystemModule,
    SystemProject, SystemUse, SystemUseKind,
};
use crate::view::{ViewEdge, ViewEdgeKind};

const CLASS_TARGET_PREFIX: &str = "class:";
const TABLE_TARGET_PREFIX: &str = "table:";
const EXTERNAL_TARGET_PREFIX: &str = "external:";
const UNKNOWN_LINE: u32 = u32::MAX;
const FILE_KEY_PREFIX: &str = "ts:";
const HOOK_PREFIX: &str = "use";
const FILE_KIND_PRIORITY: [ClassKind; 4] = [
    ClassKind::Component,
    ClassKind::Hook,
    ClassKind::Operation,
    ClassKind::Function,
];

struct ClassDraft {
    project_index: usize,
    module: String,
    name: String,
    path: String,
    kind: Option<ClassKind>,
    members: BTreeSet<(u32, String)>,
    uses: BTreeSet<SystemUse>,
    member_signatures: BTreeMap<String, String>,
    member_summaries: BTreeMap<String, String>,
}

#[must_use]
pub fn build_system_map(
    head: &Snapshot,
    linked_requests: &LinkedRequests,
    view_edges: &[ViewEdge],
    traced_symbols: &BTreeSet<String>,
) -> SystemMap {
    let graph = SystemGraph::new(head, linked_requests);
    let mut drafts = create_class_drafts(&graph);

    remove_untraced_member_docs(&mut drafts, &graph, traced_symbols);
    add_edge_uses(&mut drafts, view_edges, &graph);
    add_dispatch_uses(&mut drafts, &head.dispatches, &graph, is_between_classes);

    build_map(drafts, &graph)
}

pub fn build_running_map<'edge>(
    dispatches: &[Dispatch],
    running_edges: impl IntoIterator<Item = &'edge ViewEdge>,
    graph: &SystemGraph,
) -> SystemMap {
    let mut drafts = create_class_drafts(graph);

    add_edge_uses(&mut drafts, running_edges, graph);
    add_dispatch_uses(&mut drafts, dispatches, graph, is_between_members);

    build_map(drafts, graph)
}

fn build_map(drafts: BTreeMap<String, ClassDraft>, graph: &SystemGraph) -> SystemMap {
    SystemMap {
        entrypoints: graph.collect_entrypoints(),
        projects: build_projects(drafts, &graph.projects),
    }
}

fn is_between_classes(source: &MemberPlacement, destination: &MemberPlacement) -> bool {
    source.class_key != destination.class_key
}

fn is_between_members(source: &MemberPlacement, destination: &MemberPlacement) -> bool {
    is_between_classes(source, destination) || source.member != destination.member
}

fn create_class_drafts(graph: &SystemGraph) -> BTreeMap<String, ClassDraft> {
    let mut drafts: BTreeMap<String, ClassDraft> = BTreeMap::new();

    for (id, placement) in &graph.placements {
        let symbol = graph.symbols_by_id.get(id.as_str()).copied();
        let draft = drafts
            .entry(placement.class_key.clone())
            .or_insert_with(|| {
                let declaration = graph.declarations_by_class_key.get(&placement.class_key);

                create_class_draft(placement, declaration.copied())
            });

        add_member(draft, placement, symbol);
    }

    drafts
}

fn create_class_draft(
    placement: &MemberPlacement,
    declaration: Option<&TypeDeclaration>,
) -> ClassDraft {
    ClassDraft {
        project_index: placement.project_index,
        module: placement.module.clone(),
        name: placement.class_name.clone(),
        path: declaration.map_or_else(String::new, |declaration| declaration.location.path.clone()),
        kind: declaration.map(|declaration| ClassKind::from(declaration.kind)),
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

    if placement.class_key.starts_with(FILE_KEY_PREFIX) {
        draft.kind = select_file_kind(draft.kind, classify_file_symbol(symbol));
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

fn classify_file_symbol(symbol: &Symbol) -> Option<ClassKind> {
    match symbol.kind {
        SymbolKind::Component => Some(ClassKind::Component),
        SymbolKind::Function | SymbolKind::Method if is_hook_name(&symbol.name) => {
            Some(ClassKind::Hook)
        }
        SymbolKind::Function | SymbolKind::Method => Some(ClassKind::Function),
        SymbolKind::Operation => Some(ClassKind::Operation),
        SymbolKind::Constructor | SymbolKind::Accessor | SymbolKind::Resolver => None,
    }
}

fn is_hook_name(name: &str) -> bool {
    let local_name = name.rsplit('.').next().unwrap_or(name);

    local_name
        .strip_prefix(HOOK_PREFIX)
        .and_then(|rest| rest.chars().next())
        .is_some_and(|character| character.is_ascii_uppercase())
}

fn select_file_kind(current: Option<ClassKind>, candidate: Option<ClassKind>) -> Option<ClassKind> {
    current
        .into_iter()
        .chain(candidate)
        .min_by_key(|kind| FILE_KIND_PRIORITY.iter().position(|ranked| ranked == kind))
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

fn add_edge_uses<'edge>(
    drafts: &mut BTreeMap<String, ClassDraft>,
    view_edges: impl IntoIterator<Item = &'edge ViewEdge>,
    graph: &SystemGraph,
) {
    let head_edges = view_edges.into_iter().filter(|edge| edge.is_static());
    let structural_ends = collect_structural_ends(graph);

    for edge in head_edges {
        let Some(source) = graph.placements.get(&edge.from) else {
            continue;
        };

        if let Some(mut system_use) = map_edge_use(edge, source, graph) {
            system_use.structural = is_structural(edge, &structural_ends);
            push_use(drafts, source, system_use);
        }
    }
}

fn collect_structural_ends<'graph>(
    graph: &SystemGraph<'graph>,
) -> BTreeSet<(&'graph str, &'graph str)> {
    graph
        .edges
        .iter()
        .filter(|edge| {
            edge.kind == EdgeKind::Implements && edge.resolution == EdgeResolution::Structural
        })
        .map(|edge| (edge.from.as_str(), edge.to.as_str()))
        .collect()
}

fn is_structural(edge: &ViewEdge, structural_ends: &BTreeSet<(&str, &str)>) -> bool {
    edge.kind == ViewEdgeKind::Implements
        && structural_ends.contains(&(edge.from.as_str(), edge.to.as_str()))
}

fn map_edge_use(
    edge: &ViewEdge,
    source: &MemberPlacement,
    graph: &SystemGraph,
) -> Option<SystemUse> {
    let kind = SystemUseKind::from(edge.kind);
    let Some(destination) = graph.placements.get(&edge.to) else {
        return is_outside_target(&edge.to).then(|| SystemUse {
            target: edge.to.clone(),
            kind,
            member: Some(source.member.clone()),
            target_member: None,
            registration: None,
            structural: false,
        });
    };

    is_between_members(source, destination).then(|| SystemUse {
        target: format!("{CLASS_TARGET_PREFIX}{}", destination.class_key),
        kind,
        member: Some(source.member.clone()),
        target_member: Some(destination.member.clone()),
        registration: None,
        structural: false,
    })
}

fn add_dispatch_uses(
    drafts: &mut BTreeMap<String, ClassDraft>,
    dispatches: &[Dispatch],
    graph: &SystemGraph,
    is_kept: fn(&MemberPlacement, &MemberPlacement) -> bool,
) {
    for dispatch in dispatches {
        let (Some(source), Some(destination)) = (
            graph.placements.get(&dispatch.from),
            graph.placements.get(&dispatch.to),
        ) else {
            continue;
        };

        if is_kept(source, destination) {
            push_use(
                drafts,
                source,
                create_runs_use((source, destination), dispatch),
            );
        }
    }
}

fn create_runs_use(
    (source, destination): (&MemberPlacement, &MemberPlacement),
    dispatch: &Dispatch,
) -> SystemUse {
    SystemUse {
        target: format!("{CLASS_TARGET_PREFIX}{}", destination.class_key),
        kind: SystemUseKind::Runs,
        member: Some(source.member.clone()),
        target_member: Some(destination.member.clone()),
        registration: dispatch.registration.clone(),
        structural: false,
    }
}

fn is_outside_target(target: &str) -> bool {
    target.starts_with(TABLE_TARGET_PREFIX) || target.starts_with(EXTERNAL_TARGET_PREFIX)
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
        kind: draft.kind,
        members,
        uses: draft.uses.into_iter().collect(),
        member_signatures: draft.member_signatures,
        member_summaries: draft.member_summaries,
    }
}
