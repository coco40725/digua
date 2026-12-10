use std::collections::BTreeMap;

use crate::view::ViewEdge;
use crate::view::architecture::{MemberPlacement, ReferenceTarget, SystemUseKind};

const TABLE_PREFIX: &str = "table:";
const EXTERNAL_PREFIX: &str = "external:";

/// 一筆引用：`ViewData.edges` 裡 head 的一條邊，兩端換成卡片；實作與覆寫反過來，由實作的一方指向被實作的一方。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClassReference {
    pub from: String,
    pub to: ReferenceTarget,
    pub kind: SystemUseKind,
}

impl ClassReference {
    pub fn list(
        view_edges: &[ViewEdge],
        placements: &BTreeMap<String, MemberPlacement>,
    ) -> Vec<Self> {
        view_edges
            .iter()
            .filter(|edge| !edge.from_base)
            .filter_map(|edge| Self::locate(edge, placements))
            .collect()
    }

    fn locate(edge: &ViewEdge, placements: &BTreeMap<String, MemberPlacement>) -> Option<Self> {
        let source = placements.get(&edge.from)?;
        let kind = SystemUseKind::from(edge.kind);
        let Some(destination) = placements.get(&edge.to) else {
            return locate_outside_target(&edge.to).map(|to| Self {
                from: source.class_key.clone(),
                to,
                kind,
            });
        };

        if source.class_key == destination.class_key {
            return None;
        }

        let is_dispatch = matches!(kind, SystemUseKind::Implements | SystemUseKind::Overrides);
        let (from, to) = if is_dispatch {
            (&destination.class_key, &source.class_key)
        } else {
            (&source.class_key, &destination.class_key)
        };

        Some(Self {
            from: from.clone(),
            to: ReferenceTarget::Class(to.clone()),
            kind,
        })
    }
}

fn locate_outside_target(target: &str) -> Option<ReferenceTarget> {
    if let Some(table) = target.strip_prefix(TABLE_PREFIX) {
        return Some(ReferenceTarget::Table(table.to_owned()));
    }

    target
        .strip_prefix(EXTERNAL_PREFIX)
        .map(|service| ReferenceTarget::Service(service.to_owned()))
}
