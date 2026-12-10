use std::collections::{BTreeMap, BTreeSet};

use crate::link::LinkedRequests;
use crate::schema::{EdgeKind, ExternalCall, Snapshot, Symbol};
use crate::trace::sql::{SqlOperation, parse_table_accesses};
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
    external_calls: &[ExternalCall],
    traced_symbols: &BTreeSet<String>,
) -> SystemMap {
    let graph = SystemGraph::new(head, linked_requests);
    let mut drafts = create_class_drafts(&graph);

    remove_untraced_member_docs(&mut drafts, &graph, traced_symbols);
    add_call_uses(&mut drafts, &graph);
    add_table_uses(&mut drafts, head, &graph);
    add_external_uses(&mut drafts, external_calls, &graph);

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

fn add_call_uses(drafts: &mut BTreeMap<String, ClassDraft>, graph: &SystemGraph) {
    for edge in &graph.edges {
        let (Some(source), Some(destination)) = (
            graph.placements.get(&edge.from),
            graph.placements.get(&edge.to),
        ) else {
            continue;
        };

        if source.class_key == destination.class_key && source.member == destination.member {
            continue;
        }

        let kind = match edge.kind {
            EdgeKind::Requests => SystemUseKind::Requests,
            EdgeKind::References => SystemUseKind::References,
            EdgeKind::Implements => SystemUseKind::Implements,
            EdgeKind::Overrides => SystemUseKind::Overrides,
            _ => SystemUseKind::Calls,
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

        let db_set = access
            .via
            .as_ref()
            .and_then(|db_set_id| graph.placements.get(db_set_id));

        for table_access in parse_table_accesses(&access.sql) {
            let kind = classify_table_use(table_access.operation);
            let table_target = format!("{TABLE_TARGET_PREFIX}{}", table_access.table);

            match db_set {
                Some(db_set) => push_db_set_uses(drafts, placement, db_set, kind, table_target),
                None => push_use(
                    drafts,
                    placement,
                    create_member_use(placement, kind, table_target),
                ),
            }
        }
    }
}

fn push_db_set_uses(
    drafts: &mut BTreeMap<String, ClassDraft>,
    placement: &MemberPlacement,
    db_set: &MemberPlacement,
    kind: SystemUseKind,
    table_target: String,
) {
    let db_set_target = format!("{CLASS_TARGET_PREFIX}{}", db_set.class_key);
    let mut db_set_use = create_member_use(placement, kind, db_set_target);

    db_set_use.target_member = Some(db_set.member.clone());
    push_use(drafts, placement, db_set_use);
    push_use(
        drafts,
        db_set,
        create_member_use(db_set, SystemUseKind::Maps, table_target),
    );
}

fn create_member_use(
    placement: &MemberPlacement,
    kind: SystemUseKind,
    target: String,
) -> SystemUse {
    SystemUse {
        target,
        kind,
        member: Some(placement.member.clone()),
        target_member: None,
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

        let external_target = format!("{EXTERNAL_TARGET_PREFIX}{}", call.service);

        push_use(
            drafts,
            placement,
            create_member_use(placement, SystemUseKind::Calls, external_target),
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
