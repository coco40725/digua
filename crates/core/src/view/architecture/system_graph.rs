use std::collections::{BTreeMap, BTreeSet};

use crate::link::LinkedRequests;
use crate::schema::{Edge, EdgeKind, EntrypointKind, Snapshot, Symbol, TypeDeclaration};
use crate::view::architecture::{
    MemberPlacement, ProjectLookup, SystemEntrypoint, SystemMemberRef, TypeIndex,
};
use crate::view::{compute_csharp_class_key, split_csharp_id};

/// 系統地圖讀的圖：head 的 symbol、邊（含接上的前端請求），以及每個 id 在地圖上的位置。
pub struct SystemGraph<'snapshot> {
    pub projects: Vec<ProjectLookup>,
    pub symbols_by_id: BTreeMap<&'snapshot str, &'snapshot Symbol>,
    pub edges: Vec<&'snapshot Edge>,
    pub placements: BTreeMap<String, MemberPlacement>,
    pub declarations_by_class_key: BTreeMap<String, &'snapshot TypeDeclaration>,
}

impl<'snapshot> SystemGraph<'snapshot> {
    pub fn new(head: &'snapshot Snapshot, linked_requests: &'snapshot LinkedRequests) -> Self {
        let projects: Vec<ProjectLookup> = head.projects.iter().map(ProjectLookup::new).collect();
        let types = TypeIndex::new(&head.type_declarations);
        let symbols_by_id: BTreeMap<&str, &Symbol> = head
            .symbols
            .iter()
            .map(|symbol| (symbol.id.as_str(), symbol))
            .collect();
        let edges: Vec<&Edge> = head.edges.iter().chain(&linked_requests.edges).collect();
        let endpoint_ids = edges
            .iter()
            .flat_map(|edge| [edge.from.as_str(), edge.to.as_str()]);
        let db_set_ids = head
            .db_access
            .iter()
            .filter_map(|access| access.via.as_deref());
        let placements = symbols_by_id
            .keys()
            .copied()
            .chain(endpoint_ids)
            .chain(db_set_ids)
            .filter(|id| !is_page_route(symbols_by_id.get(id).copied()))
            .filter_map(|id| {
                let placement = MemberPlacement::locate(
                    id,
                    symbols_by_id.get(id).copied(),
                    (&projects, &types),
                )?;

                Some((id.to_owned(), placement))
            })
            .collect();

        Self {
            projects,
            symbols_by_id,
            edges,
            placements,
            declarations_by_class_key: map_declarations(&head.type_declarations, &types),
        }
    }

    pub fn collect_entrypoints(&self) -> Vec<SystemEntrypoint> {
        let mut entrypoints: Vec<SystemEntrypoint> = self
            .symbols_by_id
            .values()
            .filter_map(|symbol| self.build_entrypoint(symbol))
            .collect();

        entrypoints.sort_by(|left, right| left.id.cmp(&right.id));
        entrypoints.dedup_by(|left, right| left.id == right.id);

        entrypoints
    }

    fn build_entrypoint(&self, symbol: &Symbol) -> Option<SystemEntrypoint> {
        let entrypoint = symbol.entrypoint.as_ref()?;
        let placements = self.list_entrypoint_placements(symbol, entrypoint.kind);
        let placement = placements.first()?;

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
            renders: list_render_refs(entrypoint.kind, &placements),
            registration: entrypoint.registration.clone(),
        })
    }

    fn list_entrypoint_placements(
        &self,
        symbol: &Symbol,
        kind: EntrypointKind,
    ) -> Vec<&MemberPlacement> {
        if kind != EntrypointKind::Page {
            return self.placements.get(&symbol.id).into_iter().collect();
        }

        let mut seen: BTreeSet<(&str, &str)> = BTreeSet::new();

        self.edges
            .iter()
            .filter(|edge| edge.from == symbol.id && edge.kind == EdgeKind::Renders)
            .filter_map(|edge| self.placements.get(&edge.to))
            .filter(|placement| seen.insert((&placement.class_key, &placement.member)))
            .collect()
    }
}

fn list_render_refs(kind: EntrypointKind, placements: &[&MemberPlacement]) -> Vec<SystemMemberRef> {
    if kind != EntrypointKind::Page {
        return Vec::new();
    }

    placements
        .iter()
        .map(|placement| to_member_ref(placement))
        .collect()
}

fn to_member_ref(placement: &MemberPlacement) -> SystemMemberRef {
    SystemMemberRef {
        class: placement.class_key.clone(),
        member: placement.member.clone(),
    }
}

fn map_declarations<'snapshot>(
    declarations: &'snapshot [TypeDeclaration],
    types: &TypeIndex,
) -> BTreeMap<String, &'snapshot TypeDeclaration> {
    declarations
        .iter()
        .filter_map(|declaration| {
            let (assembly, type_path) = split_csharp_id(&declaration.id)?;
            let is_outermost = types.find_outermost(assembly, type_path) == type_path;

            is_outermost.then(|| (compute_csharp_class_key(assembly, type_path), declaration))
        })
        .collect()
}

fn is_page_route(symbol: Option<&Symbol>) -> bool {
    symbol
        .and_then(|symbol| symbol.entrypoint.as_ref())
        .is_some_and(|entrypoint| entrypoint.kind == EntrypointKind::Page)
}

pub fn describe_entrypoint_kind(kind: EntrypointKind) -> &'static str {
    match kind {
        EntrypointKind::Http => "http",
        EntrypointKind::Graphql => "graphql",
        EntrypointKind::Grpc => "grpc",
        EntrypointKind::Job => "job",
        EntrypointKind::Main => "main",
        EntrypointKind::Page => "page",
    }
}
