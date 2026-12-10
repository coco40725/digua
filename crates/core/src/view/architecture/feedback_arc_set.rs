use std::cmp::Reverse;
use std::collections::BTreeSet;

use petgraph::algo::has_path_connecting;
use petgraph::graph::{DiGraph, NodeIndex};

use crate::view::architecture::WeightedArc;

const EXACT_NODE_LIMIT: usize = 12;

type Cost = (usize, usize);

/// 拿掉之後就沒有環的一組線，`arcs` 是它們在傳進來那串線裡的位置。成員不超過 12 個時比過所有排法，
/// 保證引用數最少（`exact`）；再多就用 Eades 的貪婪排法，引用數不超過全部的一半。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeedbackArcSet {
    pub arcs: Vec<usize>,
    pub exact: bool,
}

impl FeedbackArcSet {
    #[must_use]
    pub fn new(node_count: usize, arcs: &[WeightedArc]) -> Self {
        if node_count <= EXACT_NODE_LIMIT {
            let order = find_cheapest_order(node_count, arcs);

            return Self {
                arcs: list_backward_arcs(&order, arcs),
                exact: true,
            };
        }

        let greedy_order = compute_greedy_order(node_count, arcs);
        let greedy_arcs = list_backward_arcs(&greedy_order, arcs);

        Self {
            arcs: filter_needed_arcs(node_count, arcs, greedy_arcs),
            exact: false,
        }
    }
}

fn find_cheapest_order(node_count: usize, arcs: &[WeightedArc]) -> Vec<usize> {
    let back_costs = build_back_costs(node_count, arcs);
    let full_mask = (1_usize << node_count) - 1;
    let mut costs: Vec<Cost> = vec![(usize::MAX, usize::MAX); full_mask + 1];
    let mut last_nodes: Vec<usize> = vec![0; full_mask + 1];

    costs[0] = (0, 0);

    for mask in 0..full_mask {
        extend_orders(mask, &back_costs, &mut costs, &mut last_nodes);
    }

    list_order(full_mask, &last_nodes)
}

fn build_back_costs(node_count: usize, arcs: &[WeightedArc]) -> Vec<Vec<Cost>> {
    let mut back_costs = vec![vec![(0, 0); node_count]; node_count];

    for arc in arcs {
        let cost = &mut back_costs[arc.from][arc.to];

        *cost = (cost.0 + arc.weight, cost.1 + 1);
    }

    back_costs
}

fn extend_orders(
    mask: usize,
    back_costs: &[Vec<Cost>],
    costs: &mut [Cost],
    last_nodes: &mut [usize],
) {
    let base = costs[mask];

    for node in (0..back_costs.len()).filter(|node| mask & (1 << node) == 0) {
        let entering = measure_entering_cost(node, mask, back_costs);
        let next_mask = mask | (1 << node);
        let cost = (base.0 + entering.0, base.1 + entering.1);

        if cost < costs[next_mask] {
            costs[next_mask] = cost;
            last_nodes[next_mask] = node;
        }
    }
}

fn measure_entering_cost(node: usize, mask: usize, back_costs: &[Vec<Cost>]) -> Cost {
    back_costs[node]
        .iter()
        .enumerate()
        .filter(|(earlier, _)| mask & (1 << earlier) != 0)
        .fold((0, 0), |total, (_, cost)| {
            (total.0 + cost.0, total.1 + cost.1)
        })
}

fn list_order(full_mask: usize, last_nodes: &[usize]) -> Vec<usize> {
    let mut order = Vec::new();
    let mut mask = full_mask;

    while mask != 0 {
        let node = last_nodes[mask];

        order.push(node);
        mask &= !(1 << node);
    }

    order.reverse();

    order
}

fn list_backward_arcs(order: &[usize], arcs: &[WeightedArc]) -> Vec<usize> {
    let mut positions = vec![0; order.len()];

    for (position, node) in order.iter().enumerate() {
        positions[*node] = position;
    }

    arcs.iter()
        .enumerate()
        .filter(|(_, arc)| positions[arc.from] > positions[arc.to])
        .map(|(arc_id, _)| arc_id)
        .collect()
}

fn compute_greedy_order(node_count: usize, arcs: &[WeightedArc]) -> Vec<usize> {
    let mut flows = NodeFlows::new(node_count, arcs);
    let mut head_nodes = Vec::new();
    let mut tail_nodes = Vec::new();

    while let Some((node, is_sink)) = flows.pick() {
        flows.remove(node, arcs);

        if is_sink {
            tail_nodes.push(node);
        } else {
            head_nodes.push(node);
        }
    }

    head_nodes.extend(tail_nodes.into_iter().rev());

    head_nodes
}

struct NodeFlows {
    remaining: BTreeSet<usize>,
    in_weights: Vec<usize>,
    out_weights: Vec<usize>,
    arcs_by_node: Vec<Vec<usize>>,
}

impl NodeFlows {
    fn new(node_count: usize, arcs: &[WeightedArc]) -> Self {
        let mut flows = Self {
            remaining: (0..node_count).collect(),
            in_weights: vec![0; node_count],
            out_weights: vec![0; node_count],
            arcs_by_node: vec![Vec::new(); node_count],
        };

        for (arc_id, arc) in arcs.iter().enumerate() {
            flows.out_weights[arc.from] += arc.weight;
            flows.in_weights[arc.to] += arc.weight;
            flows.arcs_by_node[arc.from].push(arc_id);
            flows.arcs_by_node[arc.to].push(arc_id);
        }

        flows
    }

    fn pick(&self) -> Option<(usize, bool)> {
        let sink = self
            .remaining
            .iter()
            .find(|node| self.out_weights[**node] == 0);
        let source = self
            .remaining
            .iter()
            .find(|node| self.in_weights[**node] == 0);

        if let Some(node) = sink {
            return Some((*node, true));
        }

        source
            .or_else(|| self.find_most_outgoing())
            .map(|node| (*node, false))
    }

    fn find_most_outgoing(&self) -> Option<&usize> {
        self.remaining.iter().max_by(|left, right| {
            let left_lead = self.out_weights[**left] + self.in_weights[**right];
            let right_lead = self.out_weights[**right] + self.in_weights[**left];

            left_lead.cmp(&right_lead).then(right.cmp(left))
        })
    }

    fn remove(&mut self, node: usize, arcs: &[WeightedArc]) {
        self.remaining.remove(&node);

        let live_arcs: Vec<WeightedArc> = self.arcs_by_node[node]
            .iter()
            .map(|arc_id| arcs[*arc_id])
            .filter(|arc| self.remaining.contains(&arc.from) || self.remaining.contains(&arc.to))
            .collect();

        for arc in live_arcs {
            self.out_weights[arc.from] -= arc.weight;
            self.in_weights[arc.to] -= arc.weight;
        }
    }
}

fn filter_needed_arcs(
    node_count: usize,
    arcs: &[WeightedArc],
    removed_arcs: Vec<usize>,
) -> Vec<usize> {
    let (mut graph, nodes) = build_kept_graph(node_count, arcs, &removed_arcs);
    let mut still_removed = Vec::new();
    let mut candidates = removed_arcs;

    candidates.sort_by_key(|arc_id| (Reverse(arcs[*arc_id].weight), *arc_id));

    for arc_id in candidates {
        let arc = arcs[arc_id];

        if has_path_connecting(&graph, nodes[arc.to], nodes[arc.from], None) {
            still_removed.push(arc_id);
        } else {
            graph.add_edge(nodes[arc.from], nodes[arc.to], ());
        }
    }

    still_removed.sort_unstable();

    still_removed
}

fn build_kept_graph(
    node_count: usize,
    arcs: &[WeightedArc],
    removed_arcs: &[usize],
) -> (DiGraph<(), ()>, Vec<NodeIndex>) {
    let removed: BTreeSet<usize> = removed_arcs.iter().copied().collect();
    let mut graph: DiGraph<(), ()> = DiGraph::new();
    let nodes: Vec<NodeIndex> = (0..node_count).map(|_| graph.add_node(())).collect();

    for (arc_id, arc) in arcs.iter().enumerate() {
        if !removed.contains(&arc_id) {
            graph.add_edge(nodes[arc.from], nodes[arc.to], ());
        }
    }

    (graph, nodes)
}
