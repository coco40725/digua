use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::crate_layers::CrateLayers;
use crate::module_layers::MODULE_LAYERS;
use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "import_direction";
const MODULE_ROOTS: [&str; 2] = ["lib", "main"];

struct ModuleReference {
    module: String,
    node: SyntaxNode,
}

#[must_use]
pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let Some(crate_layers) = find_crate_layers(&source.relative_path) else {
        return Vec::new();
    };
    let current_module = resolve_current_module(crate_layers, &source.relative_path);

    let Some(current_layer) = crate_layers.locate_layer(&current_module) else {
        let message = format!(
            "模組 `{current_module}` 沒有登記在 xtask/src/module_layers.rs，先決定它放哪一層"
        );

        return vec![Violation::new(RULE, 1, message)];
    };

    collect_module_references(source, crate_layers, &current_module)
        .iter()
        .filter(|reference| reference.module != current_module)
        .filter_map(|reference| {
            report_reference(
                source,
                crate_layers,
                &current_module,
                current_layer,
                reference,
            )
        })
        .collect()
}

fn find_crate_layers(relative_path: &str) -> Option<&'static CrateLayers> {
    MODULE_LAYERS
        .iter()
        .find(|crate_layers| relative_path.starts_with(crate_layers.source_root))
}

fn resolve_current_module(crate_layers: &CrateLayers, relative_path: &str) -> String {
    let inside_root = relative_path.trim_start_matches(crate_layers.source_root);
    let first_segment = inside_root.split('/').next().unwrap_or_default();

    first_segment.trim_end_matches(".rs").to_owned()
}

fn collect_module_references(
    source: &ParsedSource,
    crate_layers: &CrateLayers,
    current_module: &str,
) -> Vec<ModuleReference> {
    let crate_paths = source
        .root()
        .descendants()
        .filter_map(ast::Path::cast)
        .filter(|path| path.qualifier().is_none() && is_crate_keyword(path));
    let mut references: Vec<ModuleReference> = crate_paths
        .flat_map(|path| resolve_crate_path(&path))
        .collect();

    if MODULE_ROOTS.contains(&current_module) {
        references.extend(collect_root_references(source, crate_layers));
    }

    references
}

fn is_crate_keyword(path: &ast::Path) -> bool {
    path.segment()
        .is_some_and(|segment| segment.syntax().text() == "crate")
}

fn resolve_crate_path(crate_path: &ast::Path) -> Vec<ModuleReference> {
    let Some(parent) = crate_path.syntax().parent() else {
        return Vec::new();
    };

    if let Some(module_path) = ast::Path::cast(parent.clone()) {
        return describe_last_segment(&module_path).into_iter().collect();
    }

    ast::UseTree::cast(parent)
        .and_then(|use_tree| use_tree.use_tree_list())
        .into_iter()
        .flat_map(|use_tree_list| use_tree_list.use_trees())
        .filter_map(|nested_tree| nested_tree.path())
        .filter_map(|nested_path| nested_path.first_segment())
        .filter_map(|segment| describe_segment(&segment))
        .collect()
}

fn describe_last_segment(path: &ast::Path) -> Option<ModuleReference> {
    let segment = path.segment()?;

    describe_segment(&segment)
}

fn describe_segment(segment: &ast::PathSegment) -> Option<ModuleReference> {
    let name = segment.name_ref()?;

    Some(ModuleReference {
        module: name.text().to_string(),
        node: segment.syntax().clone(),
    })
}

fn collect_root_references(
    source: &ParsedSource,
    crate_layers: &CrateLayers,
) -> Vec<ModuleReference> {
    source
        .root()
        .descendants()
        .filter_map(ast::Use::cast)
        .filter_map(|use_item| use_item.use_tree()?.path()?.first_segment())
        .filter_map(|segment| describe_segment(&segment))
        .filter(|reference| crate_layers.locate_layer(&reference.module).is_some())
        .collect()
}

fn report_reference(
    source: &ParsedSource,
    crate_layers: &CrateLayers,
    current_module: &str,
    current_layer: usize,
    reference: &ModuleReference,
) -> Option<Violation> {
    let imported_module = &reference.module;
    let message = match crate_layers.locate_layer(imported_module) {
        Some(imported_layer) if imported_layer < current_layer => return None,
        Some(_) => {
            format!("`{current_module}` 不能 import 同層或更高層的 `{imported_module}`，相依只往下")
        }
        None => format!("模組 `{imported_module}` 沒有登記在 xtask/src/module_layers.rs"),
    };

    Some(Violation::new(
        RULE,
        source.locate_node_line(&reference.node),
        message,
    ))
}
