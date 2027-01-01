use std::collections::{BTreeMap, BTreeSet};

use crate::schema::TypeDeclaration;
use crate::view::split_csharp_id;

/// 每個 C# 組件宣告了哪些型別；架構圖靠它把巢狀型別併進最外層的型別。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TypeIndex {
    type_paths_by_assembly: BTreeMap<String, BTreeSet<String>>,
}

impl TypeIndex {
    #[must_use]
    pub fn new(declarations: &[TypeDeclaration]) -> Self {
        let mut type_paths_by_assembly: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();

        for (assembly, type_path) in declarations
            .iter()
            .filter_map(|declaration| split_csharp_id(&declaration.id))
        {
            type_paths_by_assembly
                .entry(assembly.to_owned())
                .or_default()
                .insert(type_path.to_owned());
        }

        Self {
            type_paths_by_assembly,
        }
    }

    #[must_use]
    pub fn find_outermost<'path>(&self, assembly: &str, type_path: &'path str) -> &'path str {
        let Some(declared_paths) = self.type_paths_by_assembly.get(assembly) else {
            return type_path;
        };

        type_path
            .match_indices('.')
            .map(|(dot_index, _)| &type_path[..dot_index])
            .find(|prefix| declared_paths.contains(*prefix))
            .unwrap_or(type_path)
    }
}

/// 功能：相依地圖
/// 規則：寫在類別裡面的類別算外層類別的一部分，不另外列出
#[cfg(test)]
mod nested_types_tests {
    use super::*;
    use crate::schema::{SourceLocation, TypeDeclarationKind};

    /// 包了三層的類別，算到最外面那一個
    #[test]
    fn a_nested_type_folds_into_the_outermost_declared_type_of_its_assembly() {
        let index = TypeIndex::new(&[
            create_declaration("cs:Api:T:Shop.Api.Listener"),
            create_declaration("cs:Api:T:Shop.Api.Listener.Mark"),
            create_declaration("cs:Api:T:Shop.Api.Listener.Mark.Step"),
        ]);

        assert_eq!(
            index.find_outermost("Api", "Shop.Api.Listener.Mark.Step"),
            "Shop.Api.Listener"
        );
        assert_eq!(
            index.find_outermost("Api", "Shop.Api.Listener"),
            "Shop.Api.Listener"
        );
    }

    /// 只有 namespace 開頭相同，或外層類別宣告在別的專案時，不會被併進去
    #[test]
    fn namespaces_and_other_assemblies_do_not_count_as_outer_types() {
        let index = TypeIndex::new(&[create_declaration("cs:Api:T:Shop.Api.Listener")]);

        assert_eq!(
            index.find_outermost("Api", "Shop.Api.Orders.OrderService"),
            "Shop.Api.Orders.OrderService"
        );
        assert_eq!(
            index.find_outermost("Worker", "Shop.Api.Listener.Mark"),
            "Shop.Api.Listener.Mark"
        );
    }

    fn create_declaration(id: &str) -> TypeDeclaration {
        TypeDeclaration {
            id: id.to_owned(),
            kind: TypeDeclarationKind::Class,
            name: id.rsplit('.').next().unwrap_or(id).to_owned(),
            location: SourceLocation {
                path: "Api/Listener.cs".to_owned(),
                start_line: 1,
                end_line: 9,
            },
        }
    }
}
