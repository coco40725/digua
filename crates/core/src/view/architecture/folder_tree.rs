use crate::view::architecture::{FolderNode, SystemModule, SystemProject, SystemRegion};
use crate::view::compare_text;

const ROOT_MODULES: [&str; 3] = ["", ".", "(global)"];
const SOURCE_ROOT: &str = "src";
const FRONTEND_SEPARATOR: char = '/';
const BACKEND_SEPARATOR: char = '.';

struct FolderDraft {
    segment: String,
    path: String,
    classes: Vec<String>,
    folders: Vec<FolderDraft>,
}

struct TreeContext {
    project_name: String,
    separator: char,
}

#[must_use]
pub fn build_folder_tree(project: &SystemProject) -> FolderNode {
    let context = TreeContext {
        project_name: project.name.clone(),
        separator: match project.region {
            SystemRegion::Frontend => FRONTEND_SEPARATOR,
            SystemRegion::Backend => BACKEND_SEPARATOR,
        },
    };
    let mut root = create_draft(String::new(), String::new());

    for module in &project.modules {
        insert_module(&mut root, module, context.separator);
    }

    if project.region == SystemRegion::Frontend {
        merge_source_root(&mut root);
    }

    let folders = build_sorted_folders(&root.folders, &context);
    let (classes, children) = compact_root(root.classes, folders);
    let truncated_children: Vec<FolderNode> = children.into_iter().map(truncate_depth).collect();

    FolderNode {
        key: format!("project:{}", project.name),
        label: project.name.clone(),
        path: String::new(),
        file_count: count_files(&classes, &truncated_children),
        classes,
        folders: truncated_children,
    }
}

fn create_draft(segment: String, path: String) -> FolderDraft {
    FolderDraft {
        segment,
        path,
        classes: Vec::new(),
        folders: Vec::new(),
    }
}

fn insert_module(root: &mut FolderDraft, module: &SystemModule, separator: char) {
    let class_keys = module.classes.iter().map(|class| class.key.clone());

    if ROOT_MODULES.contains(&module.name.as_str()) {
        root.classes.extend(class_keys);

        return;
    }

    let segments: Vec<&str> = module.name.split(separator).collect();
    let folder = find_nested_draft(root, &segments, separator);

    folder.classes.extend(class_keys);
}

fn find_nested_draft<'tree>(
    folder: &'tree mut FolderDraft,
    segments: &[&str],
    separator: char,
) -> &'tree mut FolderDraft {
    let Some((segment, rest)) = segments.split_first() else {
        return folder;
    };
    let child = find_child_draft(folder, segment, separator);

    find_nested_draft(child, rest, separator)
}

fn find_child_draft<'tree>(
    folder: &'tree mut FolderDraft,
    segment: &str,
    separator: char,
) -> &'tree mut FolderDraft {
    let known_position = folder
        .folders
        .iter()
        .position(|child| child.segment == segment);
    let position = known_position.unwrap_or_else(|| {
        let path = if folder.path.is_empty() {
            segment.to_owned()
        } else {
            format!("{}{separator}{segment}", folder.path)
        };

        let child = create_draft(segment.to_owned(), path);

        folder.folders.push(child);

        folder.folders.len() - 1
    });

    &mut folder.folders[position]
}

fn merge_source_root(root: &mut FolderDraft) {
    let Some(source_position) = root
        .folders
        .iter()
        .position(|child| child.segment == SOURCE_ROOT)
    else {
        return;
    };
    let mut source_root = root.folders.remove(source_position);
    let (moved_folders, kept_folders): (Vec<FolderDraft>, Vec<FolderDraft>) = source_root
        .folders
        .into_iter()
        .partition(|child| !is_root_segment(root, &child.segment));

    source_root.folders = kept_folders;

    if !source_root.classes.is_empty() || !source_root.folders.is_empty() {
        root.folders.insert(source_position, source_root);
    }

    root.folders.extend(moved_folders);
}

fn is_root_segment(root: &FolderDraft, segment: &str) -> bool {
    segment == SOURCE_ROOT || root.folders.iter().any(|known| known.segment == segment)
}

fn build_sorted_folders(drafts: &[FolderDraft], context: &TreeContext) -> Vec<FolderNode> {
    let mut folders: Vec<FolderNode> = drafts
        .iter()
        .map(|draft| build_folder(draft, context, draft.segment.clone()))
        .collect();

    folders.sort_by(|left, right| compare_text(&left.label, &right.label));

    folders
}

fn build_folder(draft: &FolderDraft, context: &TreeContext, label: String) -> FolderNode {
    if let ([only_child], true) = (draft.folders.as_slice(), draft.classes.is_empty()) {
        let joined_label = format!("{label}{}{}", context.separator, only_child.segment);

        return build_folder(only_child, context, joined_label);
    }

    let folders = build_sorted_folders(&draft.folders, context);

    FolderNode {
        key: format!("module:{}/{}", context.project_name, draft.path),
        label,
        path: draft.path.clone(),
        file_count: count_files(&draft.classes, &folders),
        classes: draft.classes.clone(),
        folders,
    }
}

fn compact_root(
    root_classes: Vec<String>,
    mut folders: Vec<FolderNode>,
) -> (Vec<String>, Vec<FolderNode>) {
    if !root_classes.is_empty() || folders.len() != 1 {
        return (root_classes, folders);
    }

    match folders.pop() {
        Some(only_folder) => (only_folder.classes, only_folder.folders),
        None => (root_classes, folders),
    }
}

fn truncate_depth(folder: FolderNode) -> FolderNode {
    let mut leaf_folders = list_leaf_folders(&folder, &folder.path);

    leaf_folders.sort_by(|left, right| compare_text(&left.label, &right.label));

    FolderNode {
        folders: leaf_folders,
        ..folder
    }
}

fn list_leaf_folders(folder: &FolderNode, top_path: &str) -> Vec<FolderNode> {
    folder
        .folders
        .iter()
        .flat_map(|child| {
            let own_folder = (!child.classes.is_empty()).then(|| FolderNode {
                label: strip_top_path(&child.path, top_path),
                folders: Vec::new(),
                file_count: child.classes.len(),
                ..child.clone()
            });
            let nested_folders = list_leaf_folders(child, top_path);

            own_folder.into_iter().chain(nested_folders)
        })
        .collect()
}

fn strip_top_path(path: &str, top_path: &str) -> String {
    let skipped_chars = top_path.chars().count() + 1;

    path.chars().skip(skipped_chars).collect()
}

fn count_files(classes: &[String], folders: &[FolderNode]) -> usize {
    folders.iter().fold(classes.len(), |file_count, folder| {
        file_count + folder.file_count
    })
}
