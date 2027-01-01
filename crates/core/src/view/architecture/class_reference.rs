use std::collections::BTreeMap;

use crate::schema::{Edge, Evidence};
use crate::trace::convert_edge_kind;
use crate::view::ViewEdge;
use crate::view::architecture::{MemberPlacement, ReferenceSite, ReferenceTarget, SystemUseKind};

const TABLE_PREFIX: &str = "table:";
const EXTERNAL_PREFIX: &str = "external:";
const FILE_KEY_PREFIX: &str = "ts:";

type SendersByEdge = BTreeMap<(String, String), String>;

/// 一筆引用：head 的一條邊換成卡片；實作與覆寫由實作的一方指向被實作的一方，前端把別的檔案的函式填進介面時改由填的檔案引用它。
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
        (head_edges, senders_by_edge): (&[Edge], &SendersByEdge),
    ) -> Vec<Self> {
        let evidence_by_edge = map_evidence(head_edges);

        view_edges
            .iter()
            .filter(|edge| edge.is_static())
            .filter_map(|edge| {
                let site = evidence_by_edge
                    .get(edge.id.as_str())
                    .map(|evidence| create_site(evidence, edge));
                let source = find_source(edge, placements, senders_by_edge)?;

                Self::locate(edge, (source, placements), site)
            })
            .collect()
    }

    fn locate(
        edge: &ViewEdge,
        (source, placements): (&MemberPlacement, &BTreeMap<String, MemberPlacement>),
        site: Option<ReferenceSite>,
    ) -> Option<Self> {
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

        if let Some(writer_key) = find_foreign_writer(kind, site.as_ref(), destination) {
            return Some(create_plugged_reference(writer_key, destination, site));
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

fn find_source<'placement>(
    edge: &ViewEdge,
    placements: &'placement BTreeMap<String, MemberPlacement>,
    senders_by_edge: &SendersByEdge,
) -> Option<&'placement MemberPlacement> {
    let edge_ends = (edge.from.clone(), edge.to.clone());
    let sender = senders_by_edge
        .get(&edge_ends)
        .and_then(|sender_id| placements.get(sender_id));

    sender.or_else(|| placements.get(&edge.from))
}

fn find_foreign_writer(
    kind: SystemUseKind,
    site: Option<&ReferenceSite>,
    implementation: &MemberPlacement,
) -> Option<String> {
    let writer_key = format!("{FILE_KEY_PREFIX}{}", site?.path);
    let is_frontend = implementation.class_key.starts_with(FILE_KEY_PREFIX);

    (is_dispatch(kind) && is_frontend && writer_key != implementation.class_key)
        .then_some(writer_key)
}

fn create_plugged_reference(
    writer_key: String,
    implementation: &MemberPlacement,
    site: Option<ReferenceSite>,
) -> ClassReference {
    let plugged_site = site.map(|written_site| ReferenceSite {
        kind: SystemUseKind::References,
        ..written_site
    });

    ClassReference {
        from: writer_key,
        to: ReferenceTarget::Class(implementation.class_key.clone()),
        kind: SystemUseKind::References,
        site: plugged_site,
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
