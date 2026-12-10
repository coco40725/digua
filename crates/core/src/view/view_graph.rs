use std::collections::BTreeMap;

use crate::view::{ViewCard, ViewEdge, ViewNode};

/// `ViewData` 的圖：節點、邊、卡片，另外帶用 id 找節點、卡片的索引。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct ViewGraph {
    pub nodes: Vec<ViewNode>,
    pub edges: Vec<ViewEdge>,
    pub cards: Vec<ViewCard>,
    node_index_by_id: BTreeMap<String, usize>,
    card_index_by_key: BTreeMap<String, usize>,
}

impl ViewGraph {
    #[must_use]
    pub fn new(nodes: Vec<ViewNode>, edges: Vec<ViewEdge>, cards: Vec<ViewCard>) -> Self {
        let node_index_by_id = nodes
            .iter()
            .enumerate()
            .map(|(index, node)| (node.id.clone(), index))
            .collect();
        let card_index_by_key = cards
            .iter()
            .enumerate()
            .map(|(index, card)| (card.key.clone(), index))
            .collect();

        Self {
            nodes,
            edges,
            cards,
            node_index_by_id,
            card_index_by_key,
        }
    }

    #[must_use]
    pub fn find_node(&self, id: &str) -> Option<&ViewNode> {
        self.node_index_by_id
            .get(id)
            .and_then(|index| self.nodes.get(*index))
    }

    #[must_use]
    pub fn find_card(&self, key: &str) -> Option<&ViewCard> {
        self.card_index_by_key
            .get(key)
            .and_then(|index| self.cards.get(*index))
    }

    #[must_use]
    pub fn find_node_card(&self, id: &str) -> Option<&ViewCard> {
        self.find_card(&self.find_node(id)?.card)
    }
}
