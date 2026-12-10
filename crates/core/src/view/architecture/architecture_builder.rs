use std::collections::BTreeMap;

use crate::view::architecture::database_groups::build_database_groups;
use crate::view::architecture::entry_catalog::build_entry_catalog;
use crate::view::architecture::folder_tree::build_folder_tree;
use crate::view::architecture::frontend_services::list_frontend_services;
use crate::view::architecture::lineage_builder::collect_class_lineage;
use crate::view::architecture::map_projects::split_map_projects;
use crate::view::architecture::{
    ArchitectureView, DatabaseSources, DependencyMap, MapModule, MapProject, SystemMap,
    SystemProject,
};

#[must_use]
pub fn build_architecture_view(
    map: SystemMap,
    database_sources: &DatabaseSources,
) -> ArchitectureView {
    let map_projects = split_map_projects(&map);

    ArchitectureView {
        lineage: collect_class_lineage(&map),
        catalog: build_entry_catalog(&map),
        frontend_services: list_frontend_services(&map_projects),
        databases: build_database_groups(&map, database_sources),
        groups: map_projects.iter().map(build_map_project).collect(),
        member_changes: BTreeMap::new(),
        dependencies: DependencyMap::default(),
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
        root: build_folder_tree(project),
    }
}
