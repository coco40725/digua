use std::collections::BTreeMap;

use crate::view::architecture::test_location::is_test_project_name;
use crate::view::architecture::{
    ClassKind, DeclaredLayers, DependencyUnit, DependencyUnitKind, FolderIndex, SystemClass,
    SystemMap, SystemProject, SystemRegion, is_test_location,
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

#[derive(Clone)]
struct GroupStep {
    name: String,
    kind: DependencyUnitKind,
}

struct PlacedClass {
    region: SystemRegion,
    root: Option<GroupStep>,
    folders: Vec<String>,
    folder_kind: DependencyUnitKind,
    key: String,
    name: String,
    kind: Option<ClassKind>,
}

struct ProjectPlace {
    is_multi_frontend: bool,
    is_test_project: bool,
    directory: String,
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
        let mut placed_classes: Vec<PlacedClass> = Vec::new();

        for project in &map.projects {
            placed_classes.extend(tree.place_project(project, frontend_count > 1));
        }

        let folders = collect_folders(&placed_classes);

        for placed in &placed_classes {
            tree.add_placed_class(placed, &folders);
        }

        tree.mark_layers(layers);

        tree
    }

    pub fn find_unit(&self, id: &str) -> Option<&DependencyUnit> {
        let index = self.indexes_by_id.get(id)?;

        self.units.get(*index)
    }

    pub fn add_nested_cycles(&mut self, scope_id: &str, cycle_count: usize) {
        let unit_indexes: Vec<usize> = self
            .chains
            .get(scope_id)
            .into_iter()
            .flatten()
            .filter_map(|unit_id| self.indexes_by_id.get(unit_id).copied())
            .collect();

        for unit_index in unit_indexes {
            *self.units[unit_index].nested_cycles.get_or_insert(0) += cycle_count;
        }
    }

    fn place_project(
        &mut self,
        project: &SystemProject,
        is_multi_frontend: bool,
    ) -> Vec<PlacedClass> {
        let place = ProjectPlace {
            is_multi_frontend,
            is_test_project: project.region == SystemRegion::Backend
                && is_test_project_name(&project.name),
            directory: project
                .path
                .rsplit_once('/')
                .map_or_else(String::new, |(directory, _)| directory.to_owned()),
        };
        let module_classes: Vec<(&str, &SystemClass)> = project
            .modules
            .iter()
            .flat_map(|module| {
                module
                    .classes
                    .iter()
                    .map(|class| (module.name.as_str(), class))
            })
            .collect();

        module_classes
            .into_iter()
            .filter_map(|module_class| self.place_class(project, module_class, &place))
            .collect()
    }

    fn place_class(
        &mut self,
        project: &SystemProject,
        (module, class): (&str, &SystemClass),
        place: &ProjectPlace,
    ) -> Option<PlacedClass> {
        if place.is_test_project || is_test_location(&class.path) {
            self.skipped_test_classes += 1;

            return None;
        }

        let (root, (folders, folder_kind)) = match project.region {
            SystemRegion::Backend => (
                Some(create_step(&project.name, DependencyUnitKind::Project)),
                list_backend_folders(&project.name, (module, class), &place.directory),
            ),
            SystemRegion::Frontend => (
                place
                    .is_multi_frontend
                    .then(|| create_step(&project.name, DependencyUnitKind::Package)),
                (split_source_folders(module), DependencyUnitKind::Folder),
            ),
        };

        if root.is_none() && folders.is_empty() {
            self.skipped_root_files += 1;

            return None;
        }

        Some(PlacedClass {
            region: project.region,
            root,
            folders,
            folder_kind,
            key: class.key.clone(),
            name: class.name.clone(),
            kind: class.kind,
        })
    }

    fn add_placed_class(&mut self, placed: &PlacedClass, folders: &FolderIndex) {
        let steps: Vec<GroupStep> = placed
            .root
            .iter()
            .cloned()
            .chain(list_folder_steps(placed, folders))
            .collect();
        let parent_id = self.add_groups(placed.region, steps);

        self.add_class(&parent_id, placed);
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
        match self.indexes_by_id.get(&id).copied() {
            Some(index) if step.kind == DependencyUnitKind::Folder => {
                self.units[index].kind = DependencyUnitKind::Folder;
            }
            Some(_) => {}
            None => self.push_unit(region, (id, step), parent),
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
            kinds: BTreeMap::new(),
            nested_cycles: None,
        });
    }

    fn add_class(&mut self, parent_id: &str, placed: &PlacedClass) {
        let step = create_step(&placed.name, DependencyUnitKind::Class);
        let ancestors = self.chains.get(parent_id).cloned().unwrap_or_default();

        self.push_unit(
            placed.region,
            (placed.key.clone(), step),
            Some(parent_id.to_owned()),
        );

        let ancestor_indexes: Vec<usize> = ancestors
            .iter()
            .filter_map(|ancestor_id| self.indexes_by_id.get(ancestor_id).copied())
            .collect();

        for ancestor_index in ancestor_indexes {
            count_class(&mut self.units[ancestor_index], placed.kind);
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

fn count_class(ancestor: &mut DependencyUnit, kind: Option<ClassKind>) {
    ancestor.class_count += 1;

    if let Some(kind) = kind {
        *ancestor.kinds.entry(kind).or_default() += 1;
    }
}

fn list_folder_steps(placed: &PlacedClass, folders: &FolderIndex) -> Vec<GroupStep> {
    let folder_ids = list_folder_ids(placed);
    let mut steps: Vec<GroupStep> = Vec::new();
    let mut pending: Vec<&str> = Vec::new();

    for (position, (segment, folder_id)) in placed.folders.iter().zip(&folder_ids).enumerate() {
        pending.push(segment);

        if position == 0 || !folders.is_pass_through(folder_id) {
            let name = pending.join("/");

            steps.push(create_step(&name, placed.folder_kind));
            pending.clear();
        }
    }

    steps
}

fn collect_folders(placed_classes: &[PlacedClass]) -> FolderIndex {
    let mut folders = FolderIndex::default();

    for placed in placed_classes {
        folders.add_class(&list_folder_ids(placed));
    }

    folders
}

fn list_folder_ids(placed: &PlacedClass) -> Vec<String> {
    let region = describe_region(placed.region);
    let mut parent_id = placed
        .root
        .as_ref()
        .map(|root| format!("{region}:{}", root.name));
    let mut folder_ids = Vec::new();

    for segment in &placed.folders {
        let folder_id = match &parent_id {
            Some(parent_id) => format!("{parent_id}/{segment}"),
            None => format!("{region}:{segment}"),
        };

        folder_ids.push(folder_id.clone());
        parent_id = Some(folder_id);
    }

    folder_ids
}

fn describe_region(region: SystemRegion) -> &'static str {
    match region {
        SystemRegion::Backend => "backend",
        SystemRegion::Frontend => "frontend",
    }
}

fn list_backend_folders(
    project_name: &str,
    (namespace, class): (&str, &SystemClass),
    project_directory: &str,
) -> (Vec<String>, DependencyUnitKind) {
    match find_file_folders(project_directory, &class.path) {
        Some(folders) => (folders, DependencyUnitKind::Folder),
        None => (
            split_inner_namespace(project_name, namespace),
            DependencyUnitKind::Namespace,
        ),
    }
}

fn find_file_folders(project_directory: &str, class_path: &str) -> Option<Vec<String>> {
    let relative_path = if project_directory.is_empty() {
        class_path
    } else {
        class_path
            .strip_prefix(project_directory)?
            .strip_prefix('/')?
    };
    let folder = relative_path
        .rsplit_once('/')
        .map_or("", |(folder, _)| folder);

    Some(split_path_segments(folder))
}

fn split_inner_namespace(project_name: &str, namespace: &str) -> Vec<String> {
    let is_project_root = namespace == project_name || namespace == GLOBAL_NAMESPACE;
    let inner_namespace = namespace
        .strip_prefix(project_name)
        .and_then(|rest| rest.strip_prefix('.'))
        .unwrap_or(namespace);

    if is_project_root {
        return Vec::new();
    }

    inner_namespace.split('.').map(str::to_owned).collect()
}

fn create_step(name: &str, kind: DependencyUnitKind) -> GroupStep {
    GroupStep {
        name: name.to_owned(),
        kind,
    }
}

fn split_path_segments(folder: &str) -> Vec<String> {
    folder
        .split('/')
        .filter(|segment| !segment.is_empty() && *segment != PROJECT_ROOT_FOLDER)
        .map(str::to_owned)
        .collect()
}

fn split_source_folders(folder: &str) -> Vec<String> {
    let segments = split_path_segments(folder);

    match segments.split_first() {
        Some((first, rest)) if first == SOURCE_ROOT => rest.to_vec(),
        _ => segments,
    }
}
