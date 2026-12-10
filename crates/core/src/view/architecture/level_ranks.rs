use std::collections::BTreeMap;

use petgraph::algo::tarjan_scc;
use petgraph::graph::{DiGraph, NodeIndex};

use crate::view::architecture::{DependencyEdge, RankedUnit};

/// 一層裡單元的排法：每個單元建議排第幾列、在第幾個循環裡，以及每個循環有哪些單元。
pub struct LevelRanks {
    pub units: Vec<RankedUnit>,
    pub cycles: Vec<Vec<String>>,
}

impl LevelRanks {
    pub fn new(unit_ids: &[String], edges: &[DependencyEdge]) -> Self {
        let graph = build_graph(unit_ids, edges);
        let mut components = tarjan_scc(&graph);

        components.reverse();

        let component_by_node = map_node_components(&components);
        let ranks = compute_component_ranks(&graph, &components, &component_by_node);
        let cycles_by_component = map_cycle_numbers(&components);
        let units = unit_ids
            .iter()
            .enumerate()
            .map(|(position, unit_id)| {
                let component = component_by_node[&NodeIndex::new(position)];

                RankedUnit {
                    id: unit_id.clone(),
                    rank: ranks[component],
                    cycle: cycles_by_component.get(&component).copied(),
                    isolated: false,
                    order: 0,
                }
            })
            .collect();
        let cycles = list_cycles(&graph, &components);

        Self { units, cycles }
    }
}

fn build_graph(unit_ids: &[String], edges: &[DependencyEdge]) -> DiGraph<String, ()> {
    let mut graph: DiGraph<String, ()> = DiGraph::new();
    let nodes_by_id: BTreeMap<&str, NodeIndex> = unit_ids
        .iter()
        .map(|unit_id| (unit_id.as_str(), graph.add_node(unit_id.clone())))
        .collect();

    for edge in edges {
        let from = nodes_by_id.get(edge.from.as_str());
        let to = nodes_by_id.get(edge.to.as_str());

        if let (Some(from), Some(to)) = (from, to) {
            graph.add_edge(*from, *to, ());
        }
    }

    graph
}

fn map_node_components(components: &[Vec<NodeIndex>]) -> BTreeMap<NodeIndex, usize> {
    components
        .iter()
        .enumerate()
        .flat_map(|(component, nodes)| nodes.iter().map(move |node| (*node, component)))
        .collect()
}

fn compute_component_ranks(
    graph: &DiGraph<String, ()>,
    components: &[Vec<NodeIndex>],
    component_by_node: &BTreeMap<NodeIndex, usize>,
) -> Vec<usize> {
    let mut ranks = vec![0; components.len()];

    for (component, nodes) in components.iter().enumerate() {
        let next_rank = ranks[component] + 1;
        let later_components: Vec<usize> = nodes
            .iter()
            .flat_map(|node| graph.neighbors(*node))
            .map(|neighbour| component_by_node[&neighbour])
            .filter(|neighbour_component| *neighbour_component != component)
            .collect();

        for later_component in later_components {
            ranks[later_component] = ranks[later_component].max(next_rank);
        }
    }

    ranks
}

fn map_cycle_numbers(components: &[Vec<NodeIndex>]) -> BTreeMap<usize, usize> {
    components
        .iter()
        .enumerate()
        .filter(|(_, nodes)| nodes.len() > 1)
        .enumerate()
        .map(|(cycle, (component, _))| (component, cycle))
        .collect()
}

fn list_cycles(graph: &DiGraph<String, ()>, components: &[Vec<NodeIndex>]) -> Vec<Vec<String>> {
    components
        .iter()
        .filter(|nodes| nodes.len() > 1)
        .map(|nodes| {
            let mut unit_ids: Vec<String> = nodes.iter().map(|node| graph[*node].clone()).collect();

            unit_ids.sort();

            unit_ids
        })
        .collect()
}
