use std::collections::BTreeMap;

use crate::view::architecture::test_location::is_test_project_name;
use crate::view::architecture::{
    DeclaredLayers, DependencyUnit, DependencyUnitKind, SystemClass, SystemMap, SystemProject,
    SystemRegion, is_test_location,
};

const SOURCE_ROOT: &str = "src";
const PROJECT_ROOT_FOLDER: &str = ".";
const GLOBAL_NAMESPACE: &str = "(global)";

/// 相依地圖的單元樹：每個單元、每個單元從最上層一路到自己的 id，以及沒放進來的測試類別和根目錄檔案數。
pub struct UnitTree {
    pub units: Vec<DependencyUnit>,
    pub chains: BTreeMap<String, Vec<String>>,
    pub skipped_test_classes: usize,
    pub skipped_root_files: usize,
    indexes_by_id: BTreeMap<String, usize>,
}

struct ClassPlace {
    is_test_project: bool,
    is_root: bool,
}

struct GroupStep {
    name: String,
    kind: DependencyUnitKind,
}

impl UnitTree {
    pub fn new(map: &SystemMap, layers: &DeclaredLayers) -> Self {
        let frontend_count = map
            .projects
            .iter()
            .filter(|project| project.region == SystemRegion::Frontend)
            .count();
        let mut tree = Self {
            units: Vec::new(),
            chains: BTreeMap::new(),
            skipped_test_classes: 0,
            skipped_root_files: 0,
            indexes_by_id: BTreeMap::new(),
        };

        for project in &map.projects {
            tree.add_project(project, frontend_count > 1);
        }

        tree.mark_layers(layers);

        tree
    }

    pub fn find_unit(&self, id: &str) -> Option<&DependencyUnit> {
        let index = self.indexes_by_id.get(id)?;

        self.units.get(*index)
    }

    fn add_project(&mut self, project: &SystemProject, is_multi_frontend: bool) {
        let is_test_project =
            project.region == SystemRegion::Backend && is_test_project_name(&project.name);

        for module in &project.modules {
            let steps = list_group_steps(project, &module.name, is_multi_frontend);
            let place = ClassPlace {
                is_test_project,
                is_root: steps.is_empty(),
            };
            let mapped_classes = self.filter_mapped_classes(&module.classes, &place);

            self.add_module(project.region, steps, &mapped_classes);
        }
    }

    fn filter_mapped_classes<'map>(
        &mut self,
        classes: &'map [SystemClass],
        place: &ClassPlace,
    ) -> Vec<&'map SystemClass> {
        let (test_classes, code_classes): (Vec<&SystemClass>, Vec<&SystemClass>) = classes
            .iter()
            .partition(|class| place.is_test_project || is_test_location(&class.path));

        self.skipped_test_classes += test_classes.len();

        if place.is_root {
            self.skipped_root_files += code_classes.len();

            return Vec::new();
        }

        code_classes
    }

    fn add_module(
        &mut self,
        region: SystemRegion,
        steps: Vec<GroupStep>,
        mapped_classes: &[&SystemClass],
    ) {
        if mapped_classes.is_empty() {
            return;
        }

        let parent_id = self.add_groups(region, steps);

        self.add_classes(region, &parent_id, mapped_classes);
    }

    fn add_classes(&mut self, region: SystemRegion, parent_id: &str, classes: &[&SystemClass]) {
        for class in classes {
            self.add_class(region, parent_id, class);
        }
    }

    fn add_groups(&mut self, region: SystemRegion, steps: Vec<GroupStep>) -> String {
        let mut chain: Vec<String> = Vec::new();

        for step in steps {
            let id = match chain.last() {
                Some(parent_id) => format!("{parent_id}/{}", step.name),
                None => format!("{}:{}", describe_region(region), step.name),
            };

            self.add_group(region, (id.clone(), step), chain.last().cloned());
            chain.push(id);
        }

        chain.last().cloned().unwrap_or_default()
    }

    fn add_group(
        &mut self,
        region: SystemRegion,
        (id, step): (String, GroupStep),
        parent: Option<String>,
    ) {
        if !self.chains.contains_key(&id) {
            self.push_unit(region, (id, step), parent);
        }
    }

    fn push_unit(
        &mut self,
        region: SystemRegion,
        (id, step): (String, GroupStep),
        parent: Option<String>,
    ) {
        let mut chain = parent
            .as_ref()
            .and_then(|parent_id| self.chains.get(parent_id))
            .cloned()
            .unwrap_or_default();

        chain.push(id.clone());
        self.chains.insert(id.clone(), chain);
        self.indexes_by_id.insert(id.clone(), self.units.len());
        self.units.push(DependencyUnit {
            id,
            name: step.name,
            kind: step.kind,
            region,
            parent,
            class_count: 0,
            layer: None,
        });
    }

    fn add_class(&mut self, region: SystemRegion, parent_id: &str, class: &SystemClass) {
        let step = GroupStep {
            name: class.name.clone(),
            kind: DependencyUnitKind::Class,
        };
        let ancestors = self.chains.get(parent_id).cloned().unwrap_or_default();

        self.push_unit(
            region,
            (class.key.clone(), step),
            Some(parent_id.to_owned()),
        );

        let ancestor_indexes: Vec<usize> = ancestors
            .iter()
            .filter_map(|ancestor_id| self.indexes_by_id.get(ancestor_id).copied())
            .collect();

        for ancestor_index in ancestor_indexes {
            self.units[ancestor_index].class_count += 1;
        }
    }

    fn mark_layers(&mut self, layers: &DeclaredLayers) {
        let mut layers_by_id: BTreeMap<String, Option<usize>> = BTreeMap::new();

        for unit in &mut self.units {
            let inherited = unit
                .parent
                .as_ref()
                .and_then(|parent_id| layers_by_id.get(parent_id).copied().flatten());
            let own = (unit.kind != DependencyUnitKind::Class)
                .then(|| layers.find_layer(unit.region, &unit.name))
                .flatten();

            unit.layer = inherited.or(own);
            layers_by_id.insert(unit.id.clone(), unit.layer);
        }
    }
}

fn describe_region(region: SystemRegion) -> &'static str {
    match region {
        SystemRegion::Backend => "backend",
        SystemRegion::Frontend => "frontend",
    }
}

fn list_group_steps(
    project: &SystemProject,
    module: &str,
    is_multi_frontend: bool,
) -> Vec<GroupStep> {
    match project.region {
        SystemRegion::Backend => list_backend_steps(&project.name, module),
        SystemRegion::Frontend if is_multi_frontend => list_package_steps(&project.name, module),
        SystemRegion::Frontend => list_folder_steps(module),
    }
}

fn list_backend_steps(project_name: &str, namespace: &str) -> Vec<GroupStep> {
    let project_step = GroupStep {
        name: project_name.to_owned(),
        kind: DependencyUnitKind::Project,
    };
    let inner_namespace = namespace
        .strip_prefix(project_name)
        .and_then(|rest| rest.strip_prefix('.'))
        .unwrap_or(namespace);
    let is_project_root = namespace == project_name || namespace == GLOBAL_NAMESPACE;
    let namespace_step = inner_namespace
        .split('.')
        .next()
        .filter(|_| !is_project_root)
        .map(|segment| GroupStep {
            name: segment.to_owned(),
            kind: DependencyUnitKind::Namespace,
        });

    std::iter::once(project_step)
        .chain(namespace_step)
        .collect()
}

fn list_folder_steps(folder: &str) -> Vec<GroupStep> {
    split_source_folders(folder)
        .iter()
        .take(2)
        .map(|name| create_folder_step(name))
        .collect()
}

fn list_package_steps(project_name: &str, folder: &str) -> Vec<GroupStep> {
    let package_step = GroupStep {
        name: project_name.to_owned(),
        kind: DependencyUnitKind::Package,
    };
    let segments = split_source_folders(folder);
    let folder_step = segments.first().map(|name| create_folder_step(name));

    std::iter::once(package_step).chain(folder_step).collect()
}

fn create_folder_step(name: &str) -> GroupStep {
    GroupStep {
        name: name.to_owned(),
        kind: DependencyUnitKind::Folder,
    }
}

fn split_source_folders(folder: &str) -> Vec<String> {
    let segments: Vec<String> = folder
        .split('/')
        .filter(|segment| !segment.is_empty() && *segment != PROJECT_ROOT_FOLDER)
        .map(str::to_owned)
        .collect();

    match segments.split_first() {
        Some((first, rest)) if first == SOURCE_ROOT => rest.to_vec(),
        _ => segments,
    }
}
