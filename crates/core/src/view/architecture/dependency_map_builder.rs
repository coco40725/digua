use std::collections::{BTreeMap, BTreeSet};

use crate::link::LinkedRequests;
use crate::schema::{ExternalCall, Snapshot};
use crate::view::ViewEdge;
use crate::view::architecture::{
    BoundaryIndex, ClassOrigin, ClassReference, CycleBreak, DependencyEdge, DependencyLevel,
    DependencyMap, DependencyUnit, DependencyUnitKind, ExternalGroupIndex, LevelOrder, LevelRanks,
    RankedUnit, ReferenceTarget, ScopedEdges, SystemGraph, SystemMap, UnitTree,
};

struct LevelSources {
    children_by_scope: BTreeMap<Option<String>, Vec<String>>,
    scoped_edges: ScopedEdges,
    references: Vec<ClassReference>,
    tree: UnitTree,
    boundaries: BoundaryIndex,
}

#[must_use]
pub fn build_dependency_map(
    (head, linked_requests): (&Snapshot, &LinkedRequests),
    (view_edges, external_calls): (&[ViewEdge], &[ExternalCall]),
    map: &SystemMap,
) -> DependencyMap {
    let graph = SystemGraph::new(head, linked_requests);
    let tree = UnitTree::new(map);
    let references: Vec<ClassReference> = ClassReference::list(
        view_edges,
        &graph.placements,
        (&head.edges, &linked_requests.senders_by_edge),
    )
    .into_iter()
    .filter(|reference| is_mapped(reference, &tree))
    .collect();
    let externals = ExternalGroupIndex::new(&references, external_calls);
    let sources = LevelSources {
        children_by_scope: group_children(&tree.units),
        scoped_edges: ScopedEdges::new(&references, &tree, &externals),
        references,
        tree,
        boundaries: BoundaryIndex::new(
            &head.boundary_configs,
            (&head.projects, map_class_origins(&graph)),
        ),
    };
    let group_scopes = sources
        .tree
        .units
        .iter()
        .filter(|unit| unit.kind != DependencyUnitKind::Class)
        .map(|unit| Some(unit.id.as_str()));
    let levels: Vec<DependencyLevel> = std::iter::once(None)
        .chain(group_scopes)
        .map(|scope| build_level(scope, &sources))
        .collect();
    let mut tree = sources.tree;

    count_nested_cycles(&mut tree, &levels);

    DependencyMap {
        units: tree.units,
        service_groups: externals.map_service_cards(),
        externals: externals.groups,
        levels,
        skipped_test_classes: tree.skipped_test_classes,
        skipped_root_files: tree.skipped_root_files,
        boundary_rules: sources.boundaries.rules,
        boundary_configs: sources.boundaries.configs,
    }
}

fn map_class_origins(graph: &SystemGraph) -> BTreeMap<String, ClassOrigin> {
    graph
        .placements
        .values()
        .filter_map(|placement| {
            let project = graph.projects.get(placement.project_index)?;
            let origin = ClassOrigin {
                assembly: project.assembly.clone()?,
                namespace: placement.module.clone(),
            };

            Some((placement.class_key.clone(), origin))
        })
        .collect()
}

fn count_nested_cycles(tree: &mut UnitTree, levels: &[DependencyLevel]) {
    for level in levels {
        if let (Some(scope_id), false) = (&level.scope, level.cycles.is_empty()) {
            tree.add_nested_cycles(scope_id, level.cycles.len());
        }
    }
}

fn is_mapped(reference: &ClassReference, tree: &UnitTree) -> bool {
    let is_target_mapped = match &reference.to {
        ReferenceTarget::Class(class_key) => tree.chains.contains_key(class_key),
        ReferenceTarget::Table(_) | ReferenceTarget::Service(_) => true,
    };

    is_target_mapped && tree.chains.contains_key(&reference.from)
}

fn group_children(units: &[DependencyUnit]) -> BTreeMap<Option<String>, Vec<String>> {
    let mut children_by_scope: BTreeMap<Option<String>, Vec<String>> = BTreeMap::new();

    for unit in units {
        children_by_scope
            .entry(unit.parent.clone())
            .or_default()
            .push(unit.id.clone());
    }

    children_by_scope
}

fn build_level(scope: Option<&str>, sources: &LevelSources) -> DependencyLevel {
    let children = sources
        .children_by_scope
        .get(&scope.map(str::to_owned))
        .cloned()
        .unwrap_or_default();
    let mut edges = sources.scoped_edges.list_edges(scope);
    let region_edges: Vec<DependencyEdge> = edges
        .iter()
        .filter(|edge| !is_cross_region(edge, &sources.tree))
        .cloned()
        .collect();
    let ranks = LevelRanks::new(&children, &region_edges);

    mark_cycle_edges(&mut edges, &ranks.units);
    mark_boundary_edges(&mut edges, scope, sources);

    let cycle_breaks = list_cycle_breaks(scope, &ranks.cycles, &edges, sources);
    let order = LevelOrder::new(&ranks.units, (&region_edges, &cycle_breaks), &sources.tree);

    order.mark_upward(&mut edges);

    DependencyLevel {
        scope: scope.map(str::to_owned),
        units: mark_isolated(order.mark_units(ranks.units), &edges),
        edges,
        cycles: ranks.cycles,
        cycle_breaks,
    }
}

fn list_cycle_breaks(
    scope: Option<&str>,
    cycles: &[Vec<String>],
    edges: &[DependencyEdge],
    sources: &LevelSources,
) -> Vec<CycleBreak> {
    let cycle_edges: Vec<DependencyEdge> =
        edges.iter().filter(|edge| edge.in_cycle).cloned().collect();
    let locate_sites = |edge: &DependencyEdge| {
        sources
            .scoped_edges
            .list_sites(scope, edge, &sources.references)
    };

    cycles
        .iter()
        .map(|members| CycleBreak::new(members, &cycle_edges, locate_sites))
        .collect()
}

fn mark_cycle_edges(edges: &mut [DependencyEdge], ranked_units: &[RankedUnit]) {
    let cycles_by_unit: BTreeMap<&str, usize> = ranked_units
        .iter()
        .filter_map(|ranked| Some((ranked.id.as_str(), ranked.cycle?)))
        .collect();

    for edge in edges {
        let from_cycle = cycles_by_unit.get(edge.from.as_str());

        edge.in_cycle = from_cycle.is_some() && from_cycle == cycles_by_unit.get(edge.to.as_str());
    }
}

fn mark_boundary_edges(edges: &mut [DependencyEdge], scope: Option<&str>, sources: &LevelSources) {
    for edge in edges {
        let class_pairs = sources
            .scoped_edges
            .list_class_pairs(scope, edge, &sources.references);
        let verdict = sources.boundaries.compute_verdict(class_pairs);

        edge.violation = !verdict.violated_rules.is_empty();
        edge.rules = verdict.rules;
        edge.violated_rules = verdict.violated_rules;
    }
}

fn mark_isolated(ranked_units: Vec<RankedUnit>, edges: &[DependencyEdge]) -> Vec<RankedUnit> {
    let level_ids: BTreeSet<&str> = ranked_units
        .iter()
        .map(|ranked| ranked.id.as_str())
        .collect();
    let end_ids: BTreeSet<String> = edges
        .iter()
        .filter(|edge| is_level_link(edge, &level_ids))
        .flat_map(|edge| [edge.from.clone(), edge.to.clone()])
        .collect();

    ranked_units
        .into_iter()
        .map(|ranked| RankedUnit {
            isolated: !end_ids.contains(ranked.id.as_str()),
            ..ranked
        })
        .collect()
}

fn is_level_link(edge: &DependencyEdge, level_ids: &BTreeSet<&str>) -> bool {
    level_ids.contains(edge.from.as_str()) && level_ids.contains(edge.to.as_str())
}

fn is_cross_region(edge: &DependencyEdge, tree: &UnitTree) -> bool {
    let (Some(from), Some(to)) = (tree.find_unit(&edge.from), tree.find_unit(&edge.to)) else {
        return false;
    };

    from.region != to.region
}
