use super::{EntrypointIndex, describe_root_type};
use crate::schema::{OutboundRequest, RequestTarget};

pub(super) fn match_nested_fields(
    request: &OutboundRequest,
    index: &EntrypointIndex,
) -> Vec<String> {
    let RequestTarget::Graphql {
        operation,
        nested_fields,
        ..
    } = &request.target
    else {
        return Vec::new();
    };
    let root_type = describe_root_type(*operation);
    let mut entrypoint_ids: Vec<String> = nested_fields
        .iter()
        .flat_map(|field_path| match_nested_field(root_type, field_path, index))
        .collect();

    entrypoint_ids.sort();
    entrypoint_ids.dedup();

    entrypoint_ids
}

fn match_nested_field(root_type: &str, field_path: &str, index: &EntrypointIndex) -> Vec<String> {
    let segments: Vec<&str> = field_path.split('.').collect();
    let Some((field_name, parent_fields)) = segments.split_last() else {
        return Vec::new();
    };
    let matched = match find_parent_type(root_type, parent_fields, index) {
        Some(parent_type) => index
            .graphql_ids_by_field
            .get(&format!("{parent_type}.{field_name}")),
        None => index.nested_ids_by_field.get(*field_name),
    };

    matched.cloned().unwrap_or_default()
}

fn find_parent_type(
    root_type: &str,
    parent_fields: &[&str],
    index: &EntrypointIndex,
) -> Option<String> {
    parent_fields
        .iter()
        .try_fold(root_type.to_owned(), |owner, field_name| {
            index
                .returns_by_field
                .get(&format!("{owner}.{field_name}"))
                .cloned()
        })
}
