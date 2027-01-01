use std::collections::{BTreeMap, BTreeSet};

use crate::schema::{ExternalCall, ExternalCallKind};
use crate::view::architecture::{
    ClassReference, ExternalGroup, ExternalGroupKind, ReferenceTarget,
};

const DATABASE_GROUP_ID: &str = "database";
const HTTP_GROUP_ID: &str = "http";
const OTHER_GROUP_ID: &str = "other";
const SERVICE_GROUP_PREFIX: &str = "service:";
const MAX_NAMED_GROUPS: usize = 6;
const EXTERNAL_CARD_PREFIX: &str = "external:";

/// 相依地圖底部的外部群組，以及每張資料表、每個外部服務落在哪個群組。
pub struct ExternalGroupIndex {
    pub groups: Vec<ExternalGroup>,
    group_ids_by_target: BTreeMap<ReferenceTarget, String>,
}

impl ExternalGroupIndex {
    pub fn new(references: &[ClassReference], external_calls: &[ExternalCall]) -> Self {
        let kinds_by_service: BTreeMap<&str, ExternalCallKind> = external_calls
            .iter()
            .rev()
            .map(|call| (call.service.as_str(), call.kind))
            .collect();
        let mut groups_by_id: BTreeMap<String, ExternalGroup> = BTreeMap::new();
        let mut group_ids_by_target: BTreeMap<ReferenceTarget, String> = BTreeMap::new();

        let grouped_references = references.iter().filter_map(|reference| {
            Some((reference, create_group(&reference.to, &kinds_by_service)?))
        });

        for (reference, group) in grouped_references {
            let known = groups_by_id.entry(group.id.clone()).or_insert(group);

            known.count += 1;
            group_ids_by_target.insert(reference.to.clone(), known.id.clone());
            add_member(known, &reference.to);
        }

        let groups = merge_small_groups(groups_by_id, &mut group_ids_by_target);

        Self {
            groups,
            group_ids_by_target,
        }
    }

    pub fn find_group(&self, target: &ReferenceTarget) -> Option<&str> {
        self.group_ids_by_target.get(target).map(String::as_str)
    }

    #[must_use]
    pub fn map_service_cards(&self) -> BTreeMap<String, String> {
        self.group_ids_by_target
            .iter()
            .filter_map(|(target, group_id)| match target {
                ReferenceTarget::Service(service) => {
                    Some((format!("{EXTERNAL_CARD_PREFIX}{service}"), group_id.clone()))
                }
                ReferenceTarget::Class(_) | ReferenceTarget::Table(_) => None,
            })
            .collect()
    }
}

fn create_group(
    target: &ReferenceTarget,
    kinds_by_service: &BTreeMap<&str, ExternalCallKind>,
) -> Option<ExternalGroup> {
    match target {
        ReferenceTarget::Class(_) => None,
        ReferenceTarget::Table(_) => Some(create_empty_group(
            DATABASE_GROUP_ID,
            ExternalGroupKind::Database,
            None,
        )),
        ReferenceTarget::Service(service) => {
            let service_kind = kinds_by_service.get(service.as_str()).copied();

            Some(create_service_group(service, service_kind))
        }
    }
}

fn create_service_group(service: &str, service_kind: Option<ExternalCallKind>) -> ExternalGroup {
    if service_kind == Some(ExternalCallKind::Http) {
        return create_empty_group(HTTP_GROUP_ID, ExternalGroupKind::Http, service_kind);
    }

    let product = service.split(' ').next().unwrap_or(service);

    ExternalGroup {
        name: product.to_owned(),
        ..create_empty_group(
            &format!("{SERVICE_GROUP_PREFIX}{product}"),
            ExternalGroupKind::Service,
            service_kind,
        )
    }
}

fn create_empty_group(
    id: &str,
    kind: ExternalGroupKind,
    service_kind: Option<ExternalCallKind>,
) -> ExternalGroup {
    ExternalGroup {
        id: id.to_owned(),
        kind,
        name: id.to_owned(),
        service_kind,
        members: Vec::new(),
        count: 0,
    }
}

fn add_member(group: &mut ExternalGroup, target: &ReferenceTarget) {
    let member = match target {
        ReferenceTarget::Class(name)
        | ReferenceTarget::Table(name)
        | ReferenceTarget::Service(name) => name,
    };

    if !group.members.contains(member) {
        group.members.push(member.clone());
    }
}

fn merge_small_groups(
    groups_by_id: BTreeMap<String, ExternalGroup>,
    group_ids_by_target: &mut BTreeMap<ReferenceTarget, String>,
) -> Vec<ExternalGroup> {
    let mut groups: Vec<ExternalGroup> = groups_by_id.into_values().collect();

    for group in &mut groups {
        group.members.sort();
    }

    groups.sort_by(|left, right| {
        right
            .count
            .cmp(&left.count)
            .then_with(|| left.id.cmp(&right.id))
    });

    if groups.len() <= MAX_NAMED_GROUPS + 1 {
        return groups;
    }

    ensure_database_kept(&mut groups);

    let merged_groups = groups.split_off(MAX_NAMED_GROUPS);
    let merged_ids: BTreeSet<&str> = merged_groups
        .iter()
        .map(|group| group.id.as_str())
        .collect();

    for group_id in group_ids_by_target.values_mut() {
        if merged_ids.contains(group_id.as_str()) {
            OTHER_GROUP_ID.clone_into(group_id);
        }
    }

    groups.push(ExternalGroup {
        members: merged_groups
            .iter()
            .map(|group| group.name.clone())
            .collect(),
        count: merged_groups.iter().map(|group| group.count).sum(),
        ..create_empty_group(OTHER_GROUP_ID, ExternalGroupKind::Other, None)
    });

    groups
}

fn ensure_database_kept(groups: &mut Vec<ExternalGroup>) {
    let small_database = groups
        .iter()
        .position(|group| group.id == DATABASE_GROUP_ID)
        .filter(|position| *position >= MAX_NAMED_GROUPS);

    if let Some(position) = small_database {
        let database_group = groups.remove(position);

        groups.insert(MAX_NAMED_GROUPS - 1, database_group);
    }
}
