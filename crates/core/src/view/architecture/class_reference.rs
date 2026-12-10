use std::collections::BTreeMap;

use crate::schema::{Edge, Evidence};
use crate::trace::convert_edge_kind;
use crate::view::ViewEdge;
use crate::view::architecture::{MemberPlacement, ReferenceSite, ReferenceTarget, SystemUseKind};

const TABLE_PREFIX: &str = "table:";
const EXTERNAL_PREFIX: &str = "external:";

/// 一筆引用：`ViewData.edges` 裡 head 的一條邊，兩端換成卡片；實作與覆寫反過來，由實作的一方指向被實作的一方。
/// `site` 是快照裡這條邊寫在哪一行，快照沒記位置時是 `None`。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClassReference {
    pub from: String,
    pub to: ReferenceTarget,
    pub kind: SystemUseKind,
    pub site: Option<ReferenceSite>,
}

impl ClassReference {
    pub fn list(
        view_edges: &[ViewEdge],
        placements: &BTreeMap<String, MemberPlacement>,
        head_edges: &[Edge],
    ) -> Vec<Self> {
        let evidence_by_edge = map_evidence(head_edges);

        view_edges
            .iter()
            .filter(|edge| !edge.from_base)
            .filter_map(|edge| {
                let site = evidence_by_edge
                    .get(edge.id.as_str())
                    .map(|evidence| create_site(evidence, edge));

                Self::locate(edge, placements, site)
            })
            .collect()
    }

    fn locate(
        edge: &ViewEdge,
        placements: &BTreeMap<String, MemberPlacement>,
        site: Option<ReferenceSite>,
    ) -> Option<Self> {
        let source = placements.get(&edge.from)?;
        let kind = SystemUseKind::from(edge.kind);
        let Some(destination) = placements.get(&edge.to) else {
            return locate_outside_target(&edge.to).map(|to| Self {
                from: source.class_key.clone(),
                to,
                kind,
                site,
            });
        };

        if source.class_key == destination.class_key {
            return None;
        }

        let (from, to) = if is_dispatch(kind) {
            (&destination.class_key, &source.class_key)
        } else {
            (&source.class_key, &destination.class_key)
        };

        Some(Self {
            from: from.clone(),
            to: ReferenceTarget::Class(to.clone()),
            kind,
            site,
        })
    }
}

fn map_evidence(head_edges: &[Edge]) -> BTreeMap<String, &Evidence> {
    head_edges
        .iter()
        .filter_map(|edge| {
            let evidence = edge.evidence.as_ref()?;
            let view_edge =
                ViewEdge::new(&edge.from, &edge.to, convert_edge_kind(edge.kind).into());

            Some((view_edge.id, evidence))
        })
        .collect()
}

fn create_site(evidence: &Evidence, edge: &ViewEdge) -> ReferenceSite {
    let kind = SystemUseKind::from(edge.kind);
    let (from, to) = if is_dispatch(kind) {
        (&edge.to, &edge.from)
    } else {
        (&edge.from, &edge.to)
    };

    ReferenceSite {
        path: evidence.path.clone(),
        line: evidence.line,
        kind,
        from: from.clone(),
        to: to.clone(),
    }
}

fn is_dispatch(kind: SystemUseKind) -> bool {
    matches!(kind, SystemUseKind::Implements | SystemUseKind::Overrides)
}

fn locate_outside_target(target: &str) -> Option<ReferenceTarget> {
    if let Some(table) = target.strip_prefix(TABLE_PREFIX) {
        return Some(ReferenceTarget::Table(table.to_owned()));
    }

    target
        .strip_prefix(EXTERNAL_PREFIX)
        .map(|service| ReferenceTarget::Service(service.to_owned()))
}
