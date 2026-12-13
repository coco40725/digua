use crate::schema::Symbol;
use crate::view::architecture::{ProjectLookup, TypeIndex};
use crate::view::{compute_csharp_class_key, strip_extension_block};

const CSHARP_PREFIX: &str = "cs:";
const TYPESCRIPT_PREFIX: &str = "ts:";
const MEMBER_PREFIXES: [&str; 2] = ["M:", "P:"];
const GLOBAL_NAMESPACE: &str = "(global)";
const PROJECT_ROOT_FOLDER: &str = ".";
const CONSTRUCTOR_SEGMENT: &str = "#ctor";
const CONSTRUCTOR_NAME: &str = ".ctor";

/// 一個 symbol id 在系統地圖上的位置：哪個專案、模組、哪張卡、卡裡的哪個成員。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MemberPlacement {
    pub project_index: usize,
    pub module: String,
    pub class_key: String,
    pub class_name: String,
    pub member: String,
}

impl MemberPlacement {
    #[must_use]
    pub fn locate(
        id: &str,
        symbol: Option<&Symbol>,
        (projects, types): (&[ProjectLookup], &TypeIndex),
    ) -> Option<Self> {
        let project_index = find_owner_project(id, projects)?;

        if id.starts_with(CSHARP_PREFIX) {
            return locate_csharp_member(id, symbol, (project_index, types));
        }

        locate_typescript_member(id, symbol, &projects[project_index], project_index)
    }
}

fn find_owner_project(id: &str, projects: &[ProjectLookup]) -> Option<usize> {
    projects
        .iter()
        .enumerate()
        .filter(|(_, project)| project.is_owner(id))
        .max_by_key(|(_, project)| project.directory.len())
        .map(|(project_index, _)| project_index)
}

fn locate_csharp_member(
    id: &str,
    symbol: Option<&Symbol>,
    (project_index, types): (usize, &TypeIndex),
) -> Option<MemberPlacement> {
    let (assembly, documentation_id) = id.strip_prefix(CSHARP_PREFIX)?.split_once(':')?;
    let member_path = MEMBER_PREFIXES
        .iter()
        .find_map(|prefix| documentation_id.strip_prefix(prefix))?;
    let signature = member_path.split('(').next().unwrap_or(member_path);
    let (member_owner, member_segment) = signature.rsplit_once('.')?;
    let type_path = strip_extension_block(member_owner);
    let outer_path = types.find_outermost(assembly, type_path);
    let (module, type_segment) = outer_path
        .rsplit_once('.')
        .unwrap_or((GLOBAL_NAMESPACE, outer_path));
    let base_name = remove_generic_arity(type_segment);
    let class_name = format_generic_name(type_segment);
    let member = symbol.map_or_else(
        || describe_nested_member(type_path, outer_path, member_segment),
        |symbol| strip_class_prefix(&symbol.name, &base_name),
    );

    Some(MemberPlacement {
        project_index,
        module: module.to_owned(),
        class_key: compute_csharp_class_key(assembly, outer_path),
        class_name,
        member,
    })
}

fn describe_nested_member(type_path: &str, outer_path: &str, member_segment: &str) -> String {
    let member = describe_member_segment(member_segment);
    let nested_path = type_path
        .strip_prefix(outer_path)
        .map_or("", |rest| rest.trim_start_matches('.'));

    if nested_path.is_empty() {
        return member;
    }

    format!("{}.{member}", remove_generic_arity(nested_path))
}

fn locate_typescript_member(
    id: &str,
    symbol: Option<&Symbol>,
    project: &ProjectLookup,
    project_index: usize,
) -> Option<MemberPlacement> {
    let (file_path, local_name) = id.strip_prefix(TYPESCRIPT_PREFIX)?.split_once(':')?;
    let relative_path = file_path
        .strip_prefix(&project.directory)
        .map_or(file_path, |rest| rest.trim_start_matches('/'));
    let (folder, file_name) = relative_path
        .rsplit_once('/')
        .unwrap_or((PROJECT_ROOT_FOLDER, relative_path));

    Some(MemberPlacement {
        project_index,
        module: folder.to_owned(),
        class_key: format!("{TYPESCRIPT_PREFIX}{file_path}"),
        class_name: file_name.to_owned(),
        member: symbol.map_or_else(|| local_name.to_owned(), |symbol| symbol.name.clone()),
    })
}

fn strip_class_prefix(symbol_name: &str, class_name: &str) -> String {
    let class_prefix = format!("{class_name}.");

    symbol_name
        .strip_prefix(&class_prefix)
        .unwrap_or(symbol_name)
        .trim_start_matches('.')
        .to_owned()
}

fn describe_member_segment(member_segment: &str) -> String {
    if member_segment.starts_with(CONSTRUCTOR_SEGMENT) {
        return CONSTRUCTOR_NAME.to_owned();
    }

    let without_suffix = member_segment.split('#').next().unwrap_or(member_segment);

    remove_generic_arity(without_suffix)
}

fn remove_generic_arity(name: &str) -> String {
    name.split('`').next().unwrap_or(name).to_owned()
}

fn format_generic_name(name: &str) -> String {
    let Some((base, arity_text)) = name.split_once('`') else {
        return name.to_owned();
    };
    let Ok(arity) = arity_text.parse::<usize>() else {
        return base.to_owned();
    };

    match arity {
        0 => base.to_owned(),
        1 => format!("{base}<T>"),
        count => {
            let params = (1..=count)
                .map(|index| format!("T{index}"))
                .collect::<Vec<_>>()
                .join(", ");

            format!("{base}<{params}>")
        }
    }
}
