use std::collections::BTreeMap;

use crate::view::architecture::system_classes::list_system_classes;
use crate::view::architecture::{ClassLineage, SystemMap, SystemUseKind};

const CLASS_TARGET_PREFIX: &str = "class:";

#[must_use]
pub fn collect_class_lineage(map: &SystemMap) -> BTreeMap<String, ClassLineage> {
    let mut lineage_by_class: BTreeMap<String, ClassLineage> = BTreeMap::new();
    let class_uses = list_system_classes(map).flat_map(|parent| {
        parent
            .uses
            .iter()
            .map(move |system_use| (parent.key.as_str(), system_use))
    });

    for (parent_key, system_use) in class_uses {
        let is_override = system_use.kind == SystemUseKind::Overrides;
        let is_declared_implementation =
            system_use.kind == SystemUseKind::Implements && !system_use.structural;
        let is_lineage = is_override || is_declared_implementation;
        let child_key = system_use.target.strip_prefix(CLASS_TARGET_PREFIX);

        if let (true, Some(child_key)) = (is_lineage, child_key) {
            add_lineage(&mut lineage_by_class, child_key, parent_key, is_override);
        }
    }

    lineage_by_class
}

fn add_lineage(
    lineage_by_class: &mut BTreeMap<String, ClassLineage>,
    child_key: &str,
    parent_key: &str,
    is_override: bool,
) {
    let lineage = lineage_by_class.entry(child_key.to_owned()).or_default();
    let parent_keys = if is_override {
        &mut lineage.extends
    } else {
        &mut lineage.implements
    };

    add_parent_key(parent_keys, parent_key);
}

fn add_parent_key(parent_keys: &mut Vec<String>, parent_key: &str) {
    if !parent_keys.iter().any(|known_key| known_key == parent_key) {
        parent_keys.push(parent_key.to_owned());
    }
}
