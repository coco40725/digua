use crate::view::architecture::{SystemClass, SystemMap};

pub fn list_system_classes(map: &SystemMap) -> impl Iterator<Item = &SystemClass> {
    map.projects
        .iter()
        .flat_map(|project| project.modules.iter())
        .flat_map(|module| module.classes.iter())
}
