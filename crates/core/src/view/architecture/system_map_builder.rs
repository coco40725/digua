use std::collections::{BTreeMap, BTreeSet};

use crate::link::LinkedRequests;
use crate::schema::{Snapshot, Symbol};
use crate::view::ViewEdge;
use crate::view::architecture::{
    MemberPlacement, ProjectLookup, SystemClass, SystemGraph, SystemLink, SystemMap, SystemModule,
    SystemProject, SystemUse, SystemUseKind,
};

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

    SystemMap {
        links: count_links(&drafts, &graph.projects),
        entrypoints: graph.collect_entrypoints(),
        projects: build_projects(drafts, &graph.projects),
    }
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

fn add_edge_uses(
    drafts: &mut BTreeMap<String, ClassDraft>,
    view_edges: &[ViewEdge],
    graph: &SystemGraph,
) {
    let head_edges = view_edges.iter().filter(|edge| !edge.from_base);

    for edge in head_edges {
        let Some(source) = graph.placements.get(&edge.from) else {
            continue;
        };

        if let Some(system_use) = map_edge_use(edge, source, graph) {
            push_use(drafts, source, system_use);
        }
    }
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
        });
    };

    let is_same_member =
        source.class_key == destination.class_key && source.member == destination.member;

    (!is_same_member).then(|| SystemUse {
        target: format!("{CLASS_TARGET_PREFIX}{}", destination.class_key),
        kind,
        member: Some(source.member.clone()),
        target_member: Some(destination.member.clone()),
    })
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
