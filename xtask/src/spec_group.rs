use ra_ap_syntax::ast::{self, AstToken, HasAttrs, HasName};
use ra_ap_syntax::{AstNode, NodeOrToken, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::source_kind::SourceKind;
use crate::spec_example::SpecExample;
use crate::spec_label::SpecLabel;

/// 共用同一段標註的一組測試：整合測試是一個檔，檔頭沒標時是一個模組；正式程式裡的是一個模組。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SpecGroup {
    pub label: Option<SpecLabel>,
    pub line: usize,
    pub examples: Vec<SpecExample>,
}

impl SpecGroup {
    #[must_use]
    pub fn collect(source: &ParsedSource) -> Vec<Self> {
        let groups = match source.kind {
            SourceKind::Test => read_file_groups(source),
            SourceKind::Production => read_module_groups(source),
        };

        groups
            .into_iter()
            .filter(|group| !group.examples.is_empty())
            .collect()
    }
}

fn read_file_groups(source: &ParsedSource) -> Vec<SpecGroup> {
    let file_group = read_file_group(source);

    if file_group.label.is_some() {
        return vec![file_group];
    }

    let root = source.root();
    let loose_group = SpecGroup {
        examples: root
            .children()
            .filter_map(ast::Fn::cast)
            .filter_map(|function| read_example(source, &function))
            .collect(),
        ..file_group
    };

    read_module_groups(source)
        .into_iter()
        .chain([loose_group])
        .collect()
}

fn read_file_group(source: &ParsedSource) -> SpecGroup {
    let root = source.root();
    let first_item = root
        .children()
        .find(|node| ast::Item::can_cast(node.kind()));
    let end = first_item.map_or(root.text_range().end(), |item| item.text_range().end());
    let label_lines = collect_doc_lines(&root, usize::from(end), "//!");

    SpecGroup {
        label: SpecLabel::parse(&label_lines),
        line: 1,
        examples: root
            .descendants()
            .filter_map(ast::Fn::cast)
            .filter_map(|function| read_example(source, &function))
            .collect(),
    }
}

fn read_module_groups(source: &ParsedSource) -> Vec<SpecGroup> {
    source
        .root()
        .descendants()
        .filter_map(ast::Module::cast)
        .filter_map(|module| read_module_group(source, &module))
        .collect()
}

fn read_module_group(source: &ParsedSource, module: &ast::Module) -> Option<SpecGroup> {
    let name = module.name()?;
    let name_offset = usize::from(name.syntax().text_range().start());
    let label_lines = collect_doc_lines(module.syntax(), name_offset, "///");

    Some(SpecGroup {
        label: SpecLabel::parse(&label_lines),
        line: source.locate_node_line(name.syntax()),
        examples: module
            .item_list()?
            .syntax()
            .children()
            .filter_map(ast::Fn::cast)
            .filter_map(|function| read_example(source, &function))
            .collect(),
    })
}

fn read_example(source: &ParsedSource, function: &ast::Fn) -> Option<SpecExample> {
    let name = function.name()?;
    let is_test = function
        .attrs()
        .any(|attribute| attribute.simple_name().is_some_and(|name| name == "test"));
    let name_offset = usize::from(name.syntax().text_range().start());
    let lines = collect_doc_lines(function.syntax(), name_offset, "///");

    is_test.then(|| SpecExample {
        function_name: name.text().to_string(),
        text: (!lines.is_empty()).then(|| lines.join("")),
        line: source.locate_node_line(name.syntax()),
    })
}

fn collect_doc_lines(node: &SyntaxNode, end_offset: usize, marker: &str) -> Vec<String> {
    node.descendants_with_tokens()
        .filter_map(NodeOrToken::into_token)
        .filter(|token| usize::from(token.text_range().start()) < end_offset)
        .filter_map(ast::AnyComment::cast)
        .filter_map(|comment| {
            let text = comment.text_with_markers().strip_prefix(marker)?;

            Some(text.trim().to_owned())
        })
        .collect()
}
