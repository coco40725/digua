use std::collections::{BTreeMap, BTreeSet};

use petgraph::algo::tarjan_scc;
use petgraph::graph::{DiGraph, NodeIndex};

use crate::view::architecture::DependencyEdge;

/// 一層裡被更長的路徑蓋過的線：把循環收成一點之後，起點先經過別的點也走得到終點。
pub struct ImpliedEdges {
    pairs: BTreeSet<(String, String)>,
}

struct Condensation {
    component_by_end: BTreeMap<String, usize>,
    successors: Vec<BTreeSet<usize>>,
}

impl ImpliedEdges {
    pub fn new(edges: &[DependencyEdge]) -> Self {
        let condensation = Condensation::new(edges);
        let reach = condensation.compute_reach();
        let pairs = edges
            .iter()
            .filter(|edge| condensation.is_implied(edge, &reach))
            .map(|edge| (edge.from.clone(), edge.to.clone()))
            .collect();

        Self { pairs }
    }

    pub fn has_edge(&self, edge: &DependencyEdge) -> bool {
        self.pairs.contains(&(edge.from.clone(), edge.to.clone()))
    }
}

impl Condensation {
    fn new(edges: &[DependencyEdge]) -> Self {
        let graph = build_graph(edges);
        let components = tarjan_scc(&graph);
        let end_ids = &graph;
        let component_by_end: BTreeMap<String, usize> = components
            .iter()
            .enumerate()
            .flat_map(|(component, nodes)| {
                nodes
                    .iter()
                    .map(move |node| (end_ids[*node].clone(), component))
            })
            .collect();
        let mut successors = vec![BTreeSet::new(); components.len()];

        let component_steps = edges
            .iter()
            .map(|edge| (component_by_end[&edge.from], component_by_end[&edge.to]))
            .filter(|(from, to)| from != to);

        for (from, to) in component_steps {
            successors[from].insert(to);
        }

        Self {
            component_by_end,
            successors,
        }
    }

    fn compute_reach(&self) -> Vec<BTreeSet<usize>> {
        let mut reach: Vec<BTreeSet<usize>> = Vec::with_capacity(self.successors.len());

        for next_components in &self.successors {
            let reached = next_components
                .iter()
                .flat_map(|next| std::iter::once(*next).chain(reach[*next].iter().copied()))
                .collect();

            reach.push(reached);
        }

        reach
    }

    fn is_implied(&self, edge: &DependencyEdge, reach: &[BTreeSet<usize>]) -> bool {
        let (from, to) = (
            self.component_by_end[&edge.from],
            self.component_by_end[&edge.to],
        );

        from != to
            && self.successors[from]
                .iter()
                .any(|next| *next != to && reach[*next].contains(&to))
    }
}

fn build_graph(edges: &[DependencyEdge]) -> DiGraph<String, ()> {
    let mut graph: DiGraph<String, ()> = DiGraph::new();
    let mut nodes_by_end: BTreeMap<String, NodeIndex> = BTreeMap::new();

    for edge in edges {
        let from = add_end(&mut graph, &mut nodes_by_end, &edge.from);
        let to = add_end(&mut graph, &mut nodes_by_end, &edge.to);

        graph.add_edge(from, to, ());
    }

    graph
}

fn add_end(
    graph: &mut DiGraph<String, ()>,
    nodes_by_end: &mut BTreeMap<String, NodeIndex>,
    end_id: &str,
) -> NodeIndex {
    *nodes_by_end
        .entry(end_id.to_owned())
        .or_insert_with(|| graph.add_node(end_id.to_owned()))
}
