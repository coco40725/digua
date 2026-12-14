use std::collections::{BTreeMap, BTreeSet};

use crate::view::architecture::test_location::is_test_project_name;
use crate::view::architecture::{
    ClassKind, ClassLineage, SystemClass, SystemMap, SystemProject, SystemRegion, SystemUseKind,
    TestCoverage, TestReference, is_test_location,
};

const CLASS_TARGET_PREFIX: &str = "class:";
const TABLE_TARGET_PREFIX: &str = "table:";
const EXTERNAL_TARGET_PREFIX: &str = "external:";
const MAX_HELPER_DEPTH: usize = 3;

type ClassTable<'map> = BTreeMap<&'map str, &'map SystemClass>;

#[must_use]
pub fn build_test_coverage(
    (map, extra_test_classes, rendered_classes): (
        &SystemMap,
        &[SystemClass],
        &BTreeMap<String, BTreeSet<String>>,
    ),
    lineage: &BTreeMap<String, ClassLineage>,
) -> TestCoverage {
    let (mut test_classes, production_classes) = split_classes(map);

    test_classes.extend(
        extra_test_classes
            .iter()
            .map(|class| (class.key.as_str(), class)),
    );

    let tests_by_class = map_tests_by_class((&test_classes, &production_classes), rendered_classes);
    let testable_keys = collect_testable_keys(&production_classes);
    let tested_class_count = testable_keys
        .iter()
        .filter(|key| tests_by_class.contains_key(key.as_str()))
        .count();
    let entrypoint_keys = collect_entrypoint_keys(map);
    let high_risk_uncovered = list_high_risk_uncovered(
        &production_classes,
        (&testable_keys, &entrypoint_keys),
        &tests_by_class,
    );
    let orphan_classes = list_orphan_classes(
        &production_classes,
        (&testable_keys, &entrypoint_keys),
        &tests_by_class,
        lineage,
    );

    TestCoverage {
        test_class_count: test_classes.len(),
        testable_class_count: testable_keys.len(),
        tested_class_count,
        tests_by_class,
        high_risk_uncovered,
        orphan_classes,
    }
}

fn split_classes(map: &SystemMap) -> (ClassTable<'_>, ClassTable<'_>) {
    let mut test_classes = BTreeMap::new();
    let mut production_classes = BTreeMap::new();

    for project in &map.projects {
        let is_test_project =
            project.region == SystemRegion::Backend && is_test_project_name(&project.name);

        insert_project_classes(
            project,
            is_test_project,
            &mut test_classes,
            &mut production_classes,
        );
    }

    (test_classes, production_classes)
}

fn insert_project_classes<'map>(
    project: &'map SystemProject,
    is_test_project: bool,
    test_classes: &mut ClassTable<'map>,
    production_classes: &mut ClassTable<'map>,
) {
    let classes = project
        .modules
        .iter()
        .flat_map(|module| module.classes.iter());

    for class in classes {
        if is_test_project || is_test_location(&class.path) {
            test_classes.insert(class.key.as_str(), class);
        } else {
            production_classes.insert(class.key.as_str(), class);
        }
    }
}

fn map_tests_by_class(
    (test_classes, production_classes): (&ClassTable<'_>, &ClassTable<'_>),
    rendered_classes: &BTreeMap<String, BTreeSet<String>>,
) -> BTreeMap<String, Vec<TestReference>> {
    let mut tests_by_class: BTreeMap<String, BTreeSet<TestReference>> = BTreeMap::new();

    for (test_key, test_class) in test_classes {
        let referenced_keys =
            collect_covered_production_keys(test_key, (test_classes, production_classes));
        let covered_keys =
            add_rendered_classes(referenced_keys, rendered_classes, production_classes);
        let reference = TestReference {
            key: test_class.key.clone(),
            name: test_class.name.clone(),
            path: test_class.path.clone(),
        };

        insert_test_references(&mut tests_by_class, covered_keys, &reference);
    }

    tests_by_class
        .into_iter()
        .map(|(class_key, references)| (class_key, references.into_iter().collect()))
        .collect()
}

fn add_rendered_classes(
    referenced_keys: BTreeSet<String>,
    rendered_classes: &BTreeMap<String, BTreeSet<String>>,
    production_classes: &ClassTable<'_>,
) -> BTreeSet<String> {
    let rendered_keys: Vec<String> = referenced_keys
        .iter()
        .filter_map(|class_key| rendered_classes.get(class_key))
        .flatten()
        .filter(|rendered_key| production_classes.contains_key(rendered_key.as_str()))
        .cloned()
        .collect();

    referenced_keys.into_iter().chain(rendered_keys).collect()
}

fn insert_test_references(
    tests_by_class: &mut BTreeMap<String, BTreeSet<TestReference>>,
    covered_keys: BTreeSet<String>,
    reference: &TestReference,
) {
    for class_key in covered_keys {
        tests_by_class
            .entry(class_key)
            .or_default()
            .insert(reference.clone());
    }
}

fn collect_covered_production_keys(
    start_test_key: &str,
    classes: (&ClassTable<'_>, &ClassTable<'_>),
) -> BTreeSet<String> {
    let mut visited_tests: BTreeSet<String> = BTreeSet::from([start_test_key.to_owned()]);
    let mut frontier: Vec<String> = vec![start_test_key.to_owned()];
    let mut covered: BTreeSet<String> = BTreeSet::new();

    for _ in 0..=MAX_HELPER_DEPTH {
        let next_frontier =
            advance_test_frontier(&frontier, classes, &mut visited_tests, &mut covered);

        if next_frontier.is_empty() {
            break;
        }

        frontier = next_frontier;
    }

    covered
}

fn advance_test_frontier(
    frontier: &[String],
    (test_classes, production_classes): (&ClassTable<'_>, &ClassTable<'_>),
    visited_tests: &mut BTreeSet<String>,
    covered: &mut BTreeSet<String>,
) -> Vec<String> {
    let mut next_frontier = Vec::new();

    for test_key in frontier {
        let Some(test_class) = test_classes.get(test_key.as_str()) else {
            continue;
        };

        record_test_targets(
            test_class,
            (test_classes, production_classes),
            visited_tests,
            (covered, &mut next_frontier),
        );
    }

    next_frontier
}

fn record_test_targets(
    test_class: &SystemClass,
    (test_classes, production_classes): (&ClassTable<'_>, &ClassTable<'_>),
    visited_tests: &mut BTreeSet<String>,
    (covered, next_frontier): (&mut BTreeSet<String>, &mut Vec<String>),
) {
    let targets = test_class
        .uses
        .iter()
        .filter(|system_use| !is_dispatch_kind(system_use.kind))
        .filter_map(|system_use| system_use.target.strip_prefix(CLASS_TARGET_PREFIX));

    for target_key in targets {
        if production_classes.contains_key(target_key) {
            covered.insert(target_key.to_owned());
        } else if test_classes.contains_key(target_key)
            && visited_tests.insert(target_key.to_owned())
        {
            next_frontier.push(target_key.to_owned());
        }
    }
}

fn is_dispatch_kind(kind: SystemUseKind) -> bool {
    matches!(kind, SystemUseKind::Implements | SystemUseKind::Overrides)
}

fn is_passive_kind(kind: Option<ClassKind>) -> bool {
    matches!(
        kind,
        Some(ClassKind::Interface | ClassKind::Enum | ClassKind::Delegate)
    )
}

fn collect_testable_keys(production_classes: &ClassTable<'_>) -> BTreeSet<String> {
    production_classes
        .iter()
        .filter(|(_, class)| !is_passive_kind(class.kind))
        .map(|(key, _)| (*key).to_owned())
        .collect()
}

fn collect_entrypoint_keys(map: &SystemMap) -> BTreeSet<String> {
    map.entrypoints
        .iter()
        .map(|entry| entry.class.clone())
        .collect()
}

fn is_high_risk_class(class: &SystemClass, entrypoint_keys: &BTreeSet<String>) -> bool {
    if entrypoint_keys.contains(&class.key) {
        return true;
    }

    class.uses.iter().any(|system_use| {
        let is_table_write = system_use.kind == SystemUseKind::Writes
            && system_use.target.starts_with(TABLE_TARGET_PREFIX);
        let is_external = system_use.target.starts_with(EXTERNAL_TARGET_PREFIX);

        is_table_write || is_external
    })
}

fn list_high_risk_uncovered(
    production_classes: &ClassTable<'_>,
    (testable_keys, entrypoint_keys): (&BTreeSet<String>, &BTreeSet<String>),
    tests_by_class: &BTreeMap<String, Vec<TestReference>>,
) -> Vec<String> {
    testable_keys
        .iter()
        .filter(|key| !tests_by_class.contains_key(key.as_str()))
        .filter(|key| {
            production_classes
                .get(key.as_str())
                .is_some_and(|class| is_high_risk_class(class, entrypoint_keys))
        })
        .cloned()
        .collect()
}

fn collect_referenced_production_keys(production_classes: &ClassTable<'_>) -> BTreeSet<String> {
    production_classes
        .values()
        .flat_map(|class| {
            class
                .uses
                .iter()
                .filter(|system_use| !is_dispatch_kind(system_use.kind))
                .filter_map(|system_use| system_use.target.strip_prefix(CLASS_TARGET_PREFIX))
                .filter(move |target_key| *target_key != class.key)
                .map(str::to_owned)
        })
        .collect()
}

fn is_lineage_referenced(
    class_key: &str,
    lineage: &BTreeMap<String, ClassLineage>,
    referenced: &BTreeSet<String>,
) -> bool {
    let Some(class_lineage) = lineage.get(class_key) else {
        return false;
    };

    class_lineage
        .implements
        .iter()
        .chain(&class_lineage.extends)
        .any(|parent_key| referenced.contains(parent_key))
}

fn list_orphan_classes(
    production_classes: &ClassTable<'_>,
    (testable_keys, entrypoint_keys): (&BTreeSet<String>, &BTreeSet<String>),
    tests_by_class: &BTreeMap<String, Vec<TestReference>>,
    lineage: &BTreeMap<String, ClassLineage>,
) -> Vec<String> {
    let referenced = collect_referenced_production_keys(production_classes);

    testable_keys
        .iter()
        .filter(|key| {
            !entrypoint_keys.contains(key.as_str())
                && !referenced.contains(key.as_str())
                && !tests_by_class.contains_key(key.as_str())
                && !is_lineage_referenced(key, lineage, &referenced)
        })
        .cloned()
        .collect()
}
