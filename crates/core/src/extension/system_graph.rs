use std::collections::BTreeMap;

use crate::extension::{MemberPlacement, ProjectLookup, SystemEntrypoint};
use crate::link::LinkedRequests;
use crate::schema::{Edge, EdgeKind, EntrypointKind, Snapshot, Symbol};

/// 系統地圖讀的圖：head 的 symbol、邊（含接上的前端請求），以及每個 id 在地圖上的位置。
pub struct SystemGraph<'snapshot> {
    pub projects: Vec<ProjectLookup>,
    pub symbols_by_id: BTreeMap<&'snapshot str, &'snapshot Symbol>,
    pub edges: Vec<&'snapshot Edge>,
    pub placements: BTreeMap<String, MemberPlacement>,
}

impl<'snapshot> SystemGraph<'snapshot> {
    pub fn new(head: &'snapshot Snapshot, linked_requests: &'snapshot LinkedRequests) -> Self {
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
                let placement =
                    MemberPlacement::locate(id, symbols_by_id.get(id).copied(), &projects)?;

                Some((id.to_owned(), placement))
            })
            .collect();

        Self {
            projects,
            symbols_by_id,
            edges,
            placements,
        }
    }

    pub fn collect_entrypoints(&self) -> Vec<SystemEntrypoint> {
        let mut entrypoints: Vec<SystemEntrypoint> = self
            .symbols_by_id
            .values()
            .filter_map(|symbol| {
                let entrypoint = symbol.entrypoint.as_ref()?;
                let placement = self.find_entrypoint_placement(symbol, entrypoint.kind)?;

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

    fn find_entrypoint_placement(
        &self,
        symbol: &Symbol,
        kind: EntrypointKind,
    ) -> Option<&MemberPlacement> {
        if kind != EntrypointKind::Page {
            return self.placements.get(&symbol.id);
        }

        self.edges
            .iter()
            .filter(|edge| edge.from == symbol.id && edge.kind == EdgeKind::Renders)
            .find_map(|edge| self.placements.get(&edge.to))
    }
}

fn is_page_route(symbol: Option<&Symbol>) -> bool {
    symbol
        .and_then(|symbol| symbol.entrypoint.as_ref())
        .is_some_and(|entrypoint| entrypoint.kind == EntrypointKind::Page)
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
