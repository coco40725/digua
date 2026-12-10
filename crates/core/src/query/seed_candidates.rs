use serde::Serialize;

use crate::compare::ChangeKind;
use crate::query::{CARD_PREFIX, CandidateList, SeedCandidate};
use crate::trace::{NodeLayer, TABLE_ID_PREFIX};
use crate::view::{CardKind, ViewData, ViewNode};

const MAX_CANDIDATES: usize = 20;
const CODE_CARD_KINDS: [CardKind; 4] = [
    CardKind::Page,
    CardKind::Class,
    CardKind::Interface,
    CardKind::File,
];

/// 一個關鍵字在 `ViewData` 裡對到的起點候選：symbol、入口（頁面與 API 的 route）、資料表、類別或檔案的卡片。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Default)]
pub struct SeedCandidates {
    pub keyword: String,
    pub symbols: CandidateList,
    pub entrypoints: CandidateList,
    pub tables: CandidateList,
    pub cards: CandidateList,
}

/// 名稱、route、id 含有關鍵字（不分大小寫）的起點候選，每類最多 20 個，另外附總數。
#[must_use]
pub fn list_seed_candidates(view: &ViewData, keyword: &str) -> SeedCandidates {
    let needle = keyword.to_lowercase();
    let head_nodes: Vec<&ViewNode> = view
        .nodes
        .iter()
        .filter(|node| node.change != Some(ChangeKind::Removed))
        .collect();

    SeedCandidates {
        keyword: keyword.to_owned(),
        symbols: collect_candidates(
            head_nodes.iter().filter_map(|node| describe_symbol(node)),
            &needle,
        ),
        entrypoints: collect_candidates(
            head_nodes
                .iter()
                .filter_map(|node| describe_entrypoint(node)),
            &needle,
        ),
        tables: collect_candidates(
            head_nodes.iter().filter_map(|node| describe_table(node)),
            &needle,
        ),
        cards: collect_candidates(list_card_candidates(view), &needle),
    }
}

fn collect_candidates(
    candidates: impl Iterator<Item = SeedCandidate>,
    needle: &str,
) -> CandidateList {
    let mut matching: Vec<SeedCandidate> = candidates
        .filter(|candidate| is_matching(candidate, needle))
        .collect();

    matching.sort_by(|left, right| (&left.label, &left.seed).cmp(&(&right.label, &right.seed)));
    matching.dedup();

    CandidateList {
        total: matching.len(),
        candidates: matching.into_iter().take(MAX_CANDIDATES).collect(),
    }
}

fn is_matching(candidate: &SeedCandidate, needle: &str) -> bool {
    [
        Some(&candidate.seed),
        Some(&candidate.label),
        candidate.detail.as_ref(),
    ]
    .into_iter()
    .flatten()
    .any(|text| text.to_lowercase().contains(needle))
}

fn describe_symbol(node: &ViewNode) -> Option<SeedCandidate> {
    node.kind?;

    Some(SeedCandidate {
        seed: node.id.clone(),
        label: node.name.clone(),
        detail: node.location.as_ref().map(|location| location.path.clone()),
        entry_kind: None,
    })
}

fn describe_entrypoint(node: &ViewNode) -> Option<SeedCandidate> {
    let entrypoint = node.entrypoint.as_ref()?;

    Some(SeedCandidate {
        seed: entrypoint.route.clone(),
        label: entrypoint.route.clone(),
        detail: Some(node.name.clone()),
        entry_kind: Some(entrypoint.kind),
    })
}

fn describe_table(node: &ViewNode) -> Option<SeedCandidate> {
    let table = node.id.strip_prefix(TABLE_ID_PREFIX)?;

    (node.layer == NodeLayer::Table).then(|| SeedCandidate {
        seed: node.id.clone(),
        label: table.to_owned(),
        detail: None,
        entry_kind: None,
    })
}

fn list_card_candidates(view: &ViewData) -> impl Iterator<Item = SeedCandidate> + '_ {
    view.cards
        .iter()
        .filter(|card| CODE_CARD_KINDS.contains(&card.kind))
        .map(|card| SeedCandidate {
            seed: format!("{CARD_PREFIX}{}", card.key),
            label: card.title.clone(),
            detail: None,
            entry_kind: None,
        })
}
