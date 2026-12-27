use std::collections::{BTreeMap, BTreeSet, HashMap};

use crate::view::architecture::{HeldStatements, SystemClass, SystemEntrypoint, SystemMap};

/// 路徑清單走的地圖，加上哪些成員改了哪些表的物件、哪些成員存檔、哪些表要經過特定類別才碰得到；成員寫成 `class:<類別>#<成員>`。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct CallMap {
    pub classes_by_key: HashMap<String, SystemClass>,
    pub entrypoints: Vec<SystemEntrypoint>,
    pub changed_tables_by_member: BTreeMap<String, BTreeSet<String>>,
    pub saving_members: BTreeSet<String>,
    pub held_statements: HeldStatements,
}

impl CallMap {
    #[must_use]
    pub fn new(
        map: SystemMap,
        changed_tables_by_member: BTreeMap<String, BTreeSet<String>>,
        saving_members: BTreeSet<String>,
        held_statements: HeldStatements,
    ) -> Self {
        let classes_by_key = map
            .projects
            .into_iter()
            .flat_map(|project| project.modules)
            .flat_map(|module| module.classes)
            .map(|class| (class.key.clone(), class))
            .collect();

        Self {
            classes_by_key,
            entrypoints: map.entrypoints,
            changed_tables_by_member,
            saving_members,
            held_statements,
        }
    }
}
