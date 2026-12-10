use std::collections::BTreeSet;

use crate::query::{DependencyAnswer, LevelUnitAnswer};
use crate::view::ViewData;
use crate::view::architecture::{
    DependencyEdge, DependencyLevel, DependencyMap, DependencyUnit, DependencyUnitKind,
};

/// 相依地圖查一層的結果：那一層、名稱對到好幾個單元、對到的是沒有下一層的類別、或什麼都沒對到。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DependencyLookup {
    Found(Box<DependencyAnswer>),
    Ambiguous(Vec<DependencyUnit>),
    Leaf(DependencyUnit),
    Missing,
}

#[must_use]
pub fn find_dependency_level(view: &ViewData, unit_needle: Option<&str>) -> DependencyLookup {
    let Some(map) = view
        .architecture
        .as_ref()
        .map(|architecture| &architecture.dependencies)
    else {
        return DependencyLookup::Missing;
    };
    let scope = match unit_needle.map(|needle| find_scope(map, needle)) {
        None => None,
        Some(Ok(unit)) => Some(unit),
        Some(Err(lookup)) => return lookup,
    };
    let Some(level) = map.find_level(scope.as_ref().map(|unit| unit.id.as_str())) else {
        return DependencyLookup::Missing;
    };
    let answer = DependencyAnswer {
        config: view.coverage.architecture_config.clone(),
        ..answer_level(map, level, scope)
    };

    DependencyLookup::Found(Box::new(answer))
}

fn find_scope(map: &DependencyMap, needle: &str) -> Result<DependencyUnit, DependencyLookup> {
    let matches: Vec<&DependencyUnit> = match map.units.iter().find(|unit| unit.id == needle) {
        Some(unit) => vec![unit],
        None => map
            .units
            .iter()
            .filter(|unit| unit.name == needle)
            .collect(),
    };

    match matches.as_slice() {
        [] => Err(DependencyLookup::Missing),
        [unit] if unit.kind == DependencyUnitKind::Class => {
            Err(DependencyLookup::Leaf((*unit).clone()))
        }
        [unit] => Ok((*unit).clone()),
        _ => Err(DependencyLookup::Ambiguous(
            matches.into_iter().cloned().collect(),
        )),
    }
}

fn answer_level(
    map: &DependencyMap,
    level: &DependencyLevel,
    scope: Option<DependencyUnit>,
) -> DependencyAnswer {
    let units: Vec<LevelUnitAnswer> = level
        .units
        .iter()
        .filter_map(|ranked| {
            let unit = map.units.iter().find(|unit| unit.id == ranked.id)?;

            Some(LevelUnitAnswer {
                unit: unit.clone(),
                rank: ranked.rank,
                cycle: ranked.cycle,
                isolated: ranked.isolated,
            })
        })
        .collect();
    let level_ids: BTreeSet<&str> = level
        .units
        .iter()
        .map(|ranked| ranked.id.as_str())
        .collect();
    let end_ids: BTreeSet<&str> = level
        .edges
        .iter()
        .flat_map(|edge| [edge.from.as_str(), edge.to.as_str()])
        .filter(|end_id| !level_ids.contains(end_id))
        .collect();

    DependencyAnswer {
        scope,
        units,
        outside_units: list_units(map, &end_ids),
        externals: map
            .externals
            .iter()
            .filter(|group| end_ids.contains(group.id.as_str()))
            .cloned()
            .collect(),
        violations: list_violations(&level.edges),
        edges: select_edges_by_implied(&level.edges, false),
        implied_edges: select_edges_by_implied(&level.edges, true),
        cycles: level.cycles.clone(),
        skipped_test_classes: map.skipped_test_classes,
        skipped_root_files: map.skipped_root_files,
        config: None,
    }
}

fn list_units(map: &DependencyMap, unit_ids: &BTreeSet<&str>) -> Vec<DependencyUnit> {
    map.units
        .iter()
        .filter(|unit| unit_ids.contains(unit.id.as_str()))
        .cloned()
        .collect()
}

fn select_edges_by_implied(edges: &[DependencyEdge], implied: bool) -> Vec<DependencyEdge> {
    edges
        .iter()
        .filter(|edge| edge.implied == implied)
        .cloned()
        .collect()
}

fn list_violations(edges: &[DependencyEdge]) -> Vec<DependencyEdge> {
    edges
        .iter()
        .filter(|edge| edge.violation)
        .cloned()
        .collect()
}
