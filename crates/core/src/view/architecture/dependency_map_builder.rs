use std::collections::{BTreeMap, BTreeSet};

use crate::link::LinkedRequests;
use crate::schema::{ExternalCall, Snapshot};
use crate::view::ViewEdge;
use crate::view::architecture::{
    ClassReference, DeclaredLayers, DependencyEdge, DependencyLevel, DependencyMap, DependencyUnit,
    DependencyUnitKind, ExternalGroupIndex, ImpliedEdges, LevelRanks, RankedUnit, ReferenceTarget,
    ScopedEdges, SystemGraph, SystemMap, SystemRegion, UnitTree,
};

#[must_use]
pub fn build_dependency_map(
    (head, linked_requests): (&Snapshot, &LinkedRequests),
    (view_edges, external_calls): (&[ViewEdge], &[ExternalCall]),
    map: &SystemMap,
    layers: &DeclaredLayers,
) -> DependencyMap {
    let graph = SystemGraph::new(head, linked_requests);
    let tree = UnitTree::new(map, layers);
    let references: Vec<ClassReference> = ClassReference::list(view_edges, &graph.placements)
        .into_iter()
        .filter(|reference| is_mapped(reference, &tree))
        .collect();
    let externals = ExternalGroupIndex::new(&references, external_calls);
    let scoped_edges = ScopedEdges::new(&references, &tree, &externals);
    let children_by_scope = group_children(&tree.units);
    let group_scopes = tree
        .units
        .iter()
        .filter(|unit| unit.kind != DependencyUnitKind::Class)
        .map(|unit| Some(unit.id.as_str()));
    let levels = std::iter::once(None)
        .chain(group_scopes)
        .map(|scope| build_level(scope, &children_by_scope, &scoped_edges, &tree))
        .collect();

    DependencyMap {
        units: tree.units.clone(),
        externals: externals.groups,
        levels,
        skipped_test_classes: tree.skipped_test_classes,
        skipped_root_files: tree.skipped_root_files,
    }
}

#[must_use]
pub fn list_unmatched_layers(map: &DependencyMap, layers: &DeclaredLayers) -> Vec<String> {
    [SystemRegion::Backend, SystemRegion::Frontend]
        .into_iter()
        .flat_map(|region| {
            layers
                .list(region)
                .iter()
                .filter(move |name| !has_group(map, region, name))
                .cloned()
        })
        .collect()
}

fn has_group(map: &DependencyMap, region: SystemRegion, name: &str) -> bool {
    map.units.iter().any(|unit| {
        unit.kind != DependencyUnitKind::Class && unit.region == region && unit.name == name
    })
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

fn build_level(
    scope: Option<&str>,
    children_by_scope: &BTreeMap<Option<String>, Vec<String>>,
    scoped_edges: &ScopedEdges,
    tree: &UnitTree,
) -> DependencyLevel {
    let children = children_by_scope
        .get(&scope.map(str::to_owned))
        .cloned()
        .unwrap_or_default();
    let mut edges = scoped_edges.list_edges(scope);
    let region_edges: Vec<DependencyEdge> = edges
        .iter()
        .filter(|edge| !is_cross_region(edge, tree))
        .cloned()
        .collect();
    let ranks = LevelRanks::new(&children, &region_edges);
    let implied_edges = ImpliedEdges::new(&region_edges);

    mark_edges(&mut edges, &ranks.units, (tree, &implied_edges));

    DependencyLevel {
        scope: scope.map(str::to_owned),
        units: mark_isolated(ranks.units, &edges),
        edges,
        cycles: ranks.cycles,
    }
}

fn mark_edges(
    edges: &mut [DependencyEdge],
    ranked_units: &[RankedUnit],
    (tree, implied_edges): (&UnitTree, &ImpliedEdges),
) {
    let cycles_by_unit: BTreeMap<&str, usize> = ranked_units
        .iter()
        .filter_map(|ranked| Some((ranked.id.as_str(), ranked.cycle?)))
        .collect();

    for edge in edges {
        let from_cycle = cycles_by_unit.get(edge.from.as_str());

        edge.in_cycle = from_cycle.is_some() && from_cycle == cycles_by_unit.get(edge.to.as_str());
        edge.violation = is_violation(edge, tree);
        edge.implied = !edge.in_cycle && !edge.violation && implied_edges.has_edge(edge);
    }
}

fn mark_isolated(ranked_units: Vec<RankedUnit>, edges: &[DependencyEdge]) -> Vec<RankedUnit> {
    let end_ids: BTreeSet<&str> = edges
        .iter()
        .flat_map(|edge| [edge.from.as_str(), edge.to.as_str()])
        .collect();

    ranked_units
        .into_iter()
        .map(|ranked| RankedUnit {
            isolated: !end_ids.contains(ranked.id.as_str()),
            ..ranked
        })
        .collect()
}

fn is_cross_region(edge: &DependencyEdge, tree: &UnitTree) -> bool {
    let (Some(from), Some(to)) = (tree.find_unit(&edge.from), tree.find_unit(&edge.to)) else {
        return false;
    };

    from.region != to.region
}

fn is_violation(edge: &DependencyEdge, tree: &UnitTree) -> bool {
    let (Some(from), Some(to)) = (tree.find_unit(&edge.from), tree.find_unit(&edge.to)) else {
        return false;
    };

    from.region == to.region
        && matches!((from.layer, to.layer), (Some(from_layer), Some(to_layer)) if from_layer > to_layer)
}
