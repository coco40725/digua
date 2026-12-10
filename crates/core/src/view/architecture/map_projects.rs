use crate::view::architecture::{SystemMap, SystemModule, SystemProject, SystemRegion};

const SOURCE_ROOT: &str = "src";
const ROOT_MODULES: [&str; 2] = ["", "."];
const FEATURE_DEPTH: usize = 2;

#[must_use]
pub fn split_map_projects(map: &SystemMap) -> Vec<SystemProject> {
    map.projects
        .iter()
        .flat_map(|project| match project.region {
            SystemRegion::Frontend => split_frontend_project(project),
            SystemRegion::Backend => vec![project.clone()],
        })
        .collect()
}

fn split_frontend_project(project: &SystemProject) -> Vec<SystemProject> {
    let mut modules_by_feature: Vec<(String, Vec<SystemModule>)> = Vec::new();

    for module in &project.modules {
        let feature = find_feature_name(project, module);

        match modules_by_feature
            .iter_mut()
            .find(|(known_feature, _)| *known_feature == feature)
        {
            Some((_, feature_modules)) => feature_modules.push(module.clone()),
            None => modules_by_feature.push((feature, vec![module.clone()])),
        }
    }

    modules_by_feature
        .into_iter()
        .map(|(feature, modules)| SystemProject {
            name: feature,
            path: project.path.clone(),
            region: project.region,
            modules,
        })
        .collect()
}

fn find_feature_name(project: &SystemProject, module: &SystemModule) -> String {
    if ROOT_MODULES.contains(&module.name.as_str()) {
        return project.name.clone();
    }

    let segments: Vec<&str> = module.name.split('/').collect();
    let inside_segments = match segments.split_first() {
        Some((&SOURCE_ROOT, rest)) => rest,
        _ => segments.as_slice(),
    };

    if inside_segments.is_empty() {
        return SOURCE_ROOT.to_owned();
    }

    inside_segments
        .iter()
        .take(FEATURE_DEPTH)
        .copied()
        .collect::<Vec<&str>>()
        .join("/")
}
