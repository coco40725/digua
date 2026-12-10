use std::collections::BTreeSet;

use crate::view::architecture::{SystemProject, SystemRegion};

const EXTERNAL_TARGET_PREFIX: &str = "external:";

#[must_use]
pub fn list_frontend_services(map_projects: &[SystemProject]) -> Vec<String> {
    let backend_services: BTreeSet<&str> =
        list_region_services(map_projects, SystemRegion::Backend).collect();
    let mut frontend_services: Vec<String> = Vec::new();

    for service in list_region_services(map_projects, SystemRegion::Frontend) {
        let is_new = !frontend_services.iter().any(|known| known == service);

        if is_new && !backend_services.contains(service) {
            frontend_services.push(service.to_owned());
        }
    }

    frontend_services
}

fn list_region_services(
    map_projects: &[SystemProject],
    region: SystemRegion,
) -> impl Iterator<Item = &str> {
    map_projects
        .iter()
        .filter(move |project| project.region == region)
        .flat_map(|project| project.modules.iter())
        .flat_map(|module| module.classes.iter())
        .flat_map(|class| class.uses.iter())
        .map(|system_use| system_use.target.as_str())
        .filter(|target| target.starts_with(EXTERNAL_TARGET_PREFIX))
}
