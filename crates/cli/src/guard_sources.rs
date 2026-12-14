use std::collections::BTreeSet;
use std::path::Path;

use digua_core::view::architecture::{GuardSource, GuardSourceKind};

use crate::guard_rules::{
    parse_csproj_references, parse_depcruise_rules, parse_eslint_boundary_rules,
    parse_eslint_framework_rules, parse_module_layers_rules, parse_roslyn_analyzers,
    parse_test_rules,
};

const MAX_SCAN_DEPTH: usize = 6;
const MAX_READ_BYTES: u64 = 256 * 1024;
const SKIPPED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "target",
    "bin",
    "obj",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".vs",
    ".idea",
    "vendor",
];
const DEPCRUISE_NAMES: &[&str] = &[
    ".dependency-cruiser.cjs",
    ".dependency-cruiser.js",
    ".dependency-cruiser.json",
];
const ESLINT_PREFIXES: &[&str] = &["eslint.config.", ".eslintrc"];
const ARCH_TEST_WORDS: &[&str] = &[
    "arch",
    "architecture",
    "layer",
    "layers",
    "boundary",
    "boundaries",
    "dependency",
    "dependencies",
];
const ARCH_TEST_WORD_PAIRS: &[(&str, &str)] =
    &[("graph", "rules"), ("code", "rules"), ("design", "rules")];

pub fn load_guard_sources(tree_root: &Path) -> Vec<GuardSource> {
    let mut sources = BTreeSet::new();

    walk_directory(tree_root, tree_root, 0, &mut sources);

    sources.into_iter().collect()
}

fn walk_directory(
    tree_root: &Path,
    directory: &Path,
    depth: usize,
    sources: &mut BTreeSet<GuardSource>,
) {
    if depth > MAX_SCAN_DEPTH {
        return;
    }

    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };

    for entry in entries.flatten() {
        inspect_entry(tree_root, &entry.path(), depth, sources);
    }
}

fn inspect_entry(tree_root: &Path, path: &Path, depth: usize, sources: &mut BTreeSet<GuardSource>) {
    let Some(name) = path.file_name().and_then(|file| file.to_str()) else {
        return;
    };

    if path.is_dir() {
        if !SKIPPED_DIRS.contains(&name) {
            walk_directory(tree_root, path, depth + 1, sources);
        }

        return;
    }

    let Some(relative_path) = format_relative_path(tree_root, path) else {
        return;
    };

    classify_file(path, (name, &relative_path), sources);
}

fn format_relative_path(tree_root: &Path, path: &Path) -> Option<String> {
    let relative = path.strip_prefix(tree_root).ok()?;

    Some(relative.to_string_lossy().replace('\\', "/"))
}

fn classify_file(
    path: &Path,
    (name, relative_path): (&str, &str),
    sources: &mut BTreeSet<GuardSource>,
) {
    if DEPCRUISE_NAMES.contains(&name) {
        let parsed = read_small_file(path).map_or_default(|text| parse_depcruise_rules(&text));

        insert_source(
            sources,
            GuardSourceKind::DependencyBoundary,
            ("dependency-cruiser", relative_path),
            parsed,
        );
    } else if relative_path.ends_with("xtask/src/module_layers.rs") {
        let parsed = read_small_file(path).map_or_default(|text| parse_module_layers_rules(&text));

        insert_source(
            sources,
            GuardSourceKind::DependencyBoundary,
            ("xtask-module-layers", relative_path),
            parsed,
        );
    } else {
        inspect_content_rules(path, (name, relative_path), sources);
    }
}

fn inspect_content_rules(
    path: &Path,
    (name, relative_path): (&str, &str),
    sources: &mut BTreeSet<GuardSource>,
) {
    if is_eslint_config(name) {
        inspect_eslint_config(path, relative_path, sources);
    } else if is_dotnet_project_file(name) {
        inspect_dotnet_project(path, relative_path, sources);
    } else if is_test_source_file(name) {
        inspect_test_file(path, (name, relative_path), sources);
    }
}

fn inspect_eslint_config(path: &Path, relative_path: &str, sources: &mut BTreeSet<GuardSource>) {
    let Some(text) = read_small_file(path) else {
        return;
    };
    let boundary_rules = parse_eslint_boundary_rules(&text);

    if !boundary_rules.is_empty() {
        insert_source(
            sources,
            GuardSourceKind::DependencyBoundary,
            ("eslint", relative_path),
            (boundary_rules, Vec::new()),
        );
    }

    let framework_rules = parse_eslint_framework_rules(&text);

    if !framework_rules.is_empty() {
        insert_source(
            sources,
            GuardSourceKind::FrameworkGuard,
            ("eslint", relative_path),
            (framework_rules, Vec::new()),
        );
    }
}

fn inspect_dotnet_project(path: &Path, relative_path: &str, sources: &mut BTreeSet<GuardSource>) {
    let Some(text) = read_small_file(path) else {
        return;
    };
    let referenced_projects = parse_csproj_references(&text);

    if text.contains("NetArchTest") {
        insert_source(
            sources,
            GuardSourceKind::DependencyBoundary,
            ("NetArchTest", relative_path),
            (
                vec!["NetArchTest.Rules".to_owned()],
                referenced_projects.clone(),
            ),
        );
    }

    if text.contains("ArchUnitNET") {
        insert_source(
            sources,
            GuardSourceKind::DependencyBoundary,
            ("ArchUnitNET", relative_path),
            (vec!["ArchUnitNET".to_owned()], referenced_projects),
        );
    }

    let analyzers = parse_roslyn_analyzers(&text);

    if !analyzers.is_empty() {
        insert_source(
            sources,
            GuardSourceKind::FrameworkGuard,
            ("roslyn-analyzer", relative_path),
            (analyzers, Vec::new()),
        );
    }
}

fn inspect_test_file(
    path: &Path,
    (name, relative_path): (&str, &str),
    sources: &mut BTreeSet<GuardSource>,
) {
    let lowered_name = name.to_ascii_lowercase();
    let is_named_arch = is_architecture_test_name(name);

    if std::path::Path::new(&lowered_name)
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("cs"))
    {
        inspect_csharp_arch_test(path, relative_path, is_named_arch, sources);

        return;
    }

    if !is_named_arch {
        return;
    }

    let parsed = read_small_file(path).map_or_default(|text| parse_test_rules(&text));

    insert_source(
        sources,
        GuardSourceKind::ArchitectureTest,
        ("architecture-test", relative_path),
        parsed,
    );
}

fn inspect_csharp_arch_test(
    path: &Path,
    relative_path: &str,
    is_named_arch: bool,
    sources: &mut BTreeSet<GuardSource>,
) {
    let Some(text) = read_small_file(path) else {
        return;
    };
    let parsed = parse_test_rules(&text);

    if text.contains("NetArchTest") {
        insert_source(
            sources,
            GuardSourceKind::DependencyBoundary,
            ("NetArchTest", relative_path),
            parsed,
        );
    } else if text.contains("ArchUnitNET") {
        insert_source(
            sources,
            GuardSourceKind::DependencyBoundary,
            ("ArchUnitNET", relative_path),
            parsed,
        );
    } else if is_named_arch {
        insert_source(
            sources,
            GuardSourceKind::ArchitectureTest,
            ("architecture-test", relative_path),
            parsed,
        );
    }
}

fn is_architecture_test_name(name: &str) -> bool {
    let words = split_name_words(name);
    let has_word = words
        .iter()
        .any(|word| ARCH_TEST_WORDS.contains(&word.as_str()));
    let has_pair = words.windows(2).any(|pair| {
        ARCH_TEST_WORD_PAIRS
            .iter()
            .any(|(first, second)| pair[0] == *first && pair[1] == *second)
    });

    has_word || has_pair
}

fn split_name_words(name: &str) -> Vec<String> {
    let mut spaced = String::new();
    let mut previous_is_lower = false;

    for character in name.chars() {
        let is_camel_boundary = character.is_ascii_uppercase() && previous_is_lower;
        let separator = !character.is_ascii_alphanumeric() || is_camel_boundary;

        spaced.extend(separator.then_some(' '));
        spaced.extend(
            character
                .is_ascii_alphanumeric()
                .then(|| character.to_ascii_lowercase()),
        );
        previous_is_lower = character.is_ascii_lowercase() || character.is_ascii_digit();
    }

    spaced.split_whitespace().map(str::to_owned).collect()
}

fn is_eslint_config(name: &str) -> bool {
    ESLINT_PREFIXES
        .iter()
        .any(|prefix| name.starts_with(prefix))
}

fn is_dotnet_project_file(name: &str) -> bool {
    name.ends_with(".csproj") || name == "Directory.Build.props"
}

fn is_test_source_file(name: &str) -> bool {
    let lowered = name.to_ascii_lowercase();

    lowered.contains(".test.")
        || lowered.contains(".spec.")
        || lowered.ends_with("tests.cs")
        || lowered.ends_with("test.cs")
}

fn read_small_file(path: &Path) -> Option<String> {
    let metadata = std::fs::metadata(path).ok()?;

    if metadata.len() > MAX_READ_BYTES {
        return None;
    }

    std::fs::read_to_string(path).ok()
}

fn insert_source(
    sources: &mut BTreeSet<GuardSource>,
    kind: GuardSourceKind,
    (tool, relative_path): (&str, &str),
    (rules, governed_units): (Vec<String>, Vec<String>),
) {
    sources.insert(GuardSource {
        kind,
        tool: tool.to_owned(),
        path: relative_path.to_owned(),
        rules,
        governed_units,
    });
}

#[cfg(test)]
mod tests {
    use digua_core::view::architecture::{GuardSource, GuardSourceKind};

    use super::{is_architecture_test_name, load_guard_sources};

    #[test]
    fn detects_real_boundary_configs_with_parsed_layer_rules_and_units() {
        let root = tempfile::tempdir().unwrap();
        let viewer = root.path().join("viewer");

        std::fs::create_dir_all(viewer.join("src/test")).unwrap();
        std::fs::write(
            viewer.join(".dependency-cruiser.cjs"),
            "onlyBelow('filter', ['view-data', 'i18n'], 'filter only below');\nforbid('no-circular', 'no cycles');\n",
        )
        .unwrap();
        std::fs::write(
            viewer.join("eslint.config.js"),
            "export default [{ rules: { 'no-restricted-syntax': 'error' } }];",
        )
        .unwrap();
        std::fs::write(
            viewer.join("src/test/graphRules.test.ts"),
            "const RULES = [{ name: '讀 SystemClass 的 uses' }];",
        )
        .unwrap();

        let detected = load_guard_sources(root.path());

        assert!(detected.contains(&GuardSource {
            kind: GuardSourceKind::DependencyBoundary,
            tool: "dependency-cruiser".to_owned(),
            path: "viewer/.dependency-cruiser.cjs".to_owned(),
            rules: vec![
                "filter → 僅可相依 view-data, i18n".to_owned(),
                "no-circular: no cycles".to_owned(),
            ],
            governed_units: vec![
                "filter".to_owned(),
                "view-data".to_owned(),
                "i18n".to_owned(),
            ],
        }));
        assert!(detected.contains(&GuardSource {
            kind: GuardSourceKind::FrameworkGuard,
            tool: "eslint".to_owned(),
            path: "viewer/eslint.config.js".to_owned(),
            rules: vec!["no-restricted-syntax".to_owned()],
            governed_units: Vec::new(),
        }));
        assert!(detected.contains(&GuardSource {
            kind: GuardSourceKind::ArchitectureTest,
            tool: "architecture-test".to_owned(),
            path: "viewer/src/test/graphRules.test.ts".to_owned(),
            rules: vec!["讀 SystemClass 的 uses".to_owned()],
            governed_units: Vec::new(),
        }));
    }

    #[test]
    fn ignores_ordinary_source_and_node_modules_files() {
        let root = tempfile::tempdir().unwrap();
        let ignored = root.path().join("node_modules/pkg");

        std::fs::create_dir_all(&ignored).unwrap();
        std::fs::write(
            ignored.join(".dependency-cruiser.cjs"),
            "module.exports = {};",
        )
        .unwrap();
        std::fs::write(
            root.path().join("OrderServiceTests.cs"),
            "class OrderServiceTests {}",
        )
        .unwrap();

        assert_eq!(load_guard_sources(root.path()), Vec::new());
    }

    #[test]
    fn only_whole_words_mark_an_architecture_test_so_search_and_guard_names_do_not() {
        let named_tests = [
            "ArchitectureTests.cs",
            "graphRules.test.ts",
            "LayerBoundaryTests.cs",
            "insightArchitecture.test.ts",
            "ReportSearchServiceTests.cs",
            "peopleSearch.test.tsx",
            "InputGuardTests.cs",
            "ElasticsearchTests.cs",
        ];
        let architecture_tests: Vec<&str> = named_tests
            .into_iter()
            .filter(|name| is_architecture_test_name(name))
            .collect();

        assert_eq!(
            architecture_tests,
            [
                "ArchitectureTests.cs",
                "graphRules.test.ts",
                "LayerBoundaryTests.cs",
                "insightArchitecture.test.ts"
            ]
        );
    }
}
