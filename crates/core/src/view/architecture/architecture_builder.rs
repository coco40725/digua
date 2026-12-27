use std::collections::{BTreeMap, BTreeSet};

use crate::view::architecture::entry_catalog::build_entry_catalog;
use crate::view::architecture::lineage_builder::collect_class_lineage;
use crate::view::architecture::map_projects::split_map_projects;
use crate::view::architecture::{
    ArchitectureView, CallMap, DependencyMap, MapModule, MapProject, SystemClass, SystemMap,
    SystemProject, build_test_coverage,
};

#[must_use]
pub fn build_architecture_view(
    map: SystemMap,
    call_map: &CallMap,
    (test_classes, rendered_classes): (&[SystemClass], &BTreeMap<String, BTreeSet<String>>),
) -> ArchitectureView {
    let map_projects = split_map_projects(&map);
    let lineage = collect_class_lineage(&map);
    let test_coverage = build_test_coverage((&map, test_classes, rendered_classes), &lineage);

    ArchitectureView {
        lineage,
        catalog: build_entry_catalog(call_map),
        groups: map_projects.iter().map(build_map_project).collect(),
        member_changes: BTreeMap::new(),
        dependencies: DependencyMap::default(),
        test_coverage,
        map,
    }
}

fn build_map_project(project: &SystemProject) -> MapProject {
    let modules = project
        .modules
        .iter()
        .map(|module| MapModule {
            name: module.name.clone(),
            classes: module
                .classes
                .iter()
                .map(|class| class.key.clone())
                .collect(),
        })
        .collect();

    MapProject {
        name: project.name.clone(),
        path: project.path.clone(),
        region: project.region,
        modules,
    }
}
