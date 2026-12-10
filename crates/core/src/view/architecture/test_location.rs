const TEST_DIRECTORIES: [&str; 8] = [
    "test",
    "e2e",
    "tests",
    "__tests__",
    "spec",
    "specs",
    "__mocks__",
    "testing",
];
const TEST_PROJECT_SEGMENTS: [&str; 5] = ["test", "tests", "spec", "specs", "e2e"];
const TEST_PROJECT_SUFFIXES: [&str; 2] = ["Tests", "Test"];
const TEST_FILE_MARKS: [&str; 2] = [".test", ".spec"];
const SCRIPT_EXTENSIONS: [&str; 4] = ["js", "ts", "jsx", "tsx"];
const MODULE_EXTENSION_MARKS: [char; 2] = ['c', 'm'];

#[must_use]
pub fn is_test_location(path: &str) -> bool {
    let lowered_path = path.to_ascii_lowercase();

    is_inside_test_directory(&lowered_path) || is_test_file(&lowered_path)
}

#[must_use]
pub fn is_test_project_name(project_name: &str) -> bool {
    let last_segment = project_name.rsplit('.').next().unwrap_or(project_name);
    let lowered_segment = last_segment.to_ascii_lowercase();

    TEST_PROJECT_SEGMENTS.contains(&lowered_segment.as_str())
        || TEST_PROJECT_SUFFIXES
            .iter()
            .any(|suffix| last_segment.ends_with(suffix))
}

fn is_inside_test_directory(lowered_path: &str) -> bool {
    let mut segments: Vec<&str> = lowered_path.split('/').collect();

    segments.pop();

    segments
        .iter()
        .any(|segment| TEST_DIRECTORIES.contains(segment))
}

fn is_test_file(lowered_path: &str) -> bool {
    let Some((stem, extension)) = lowered_path.rsplit_once('.') else {
        return false;
    };
    let script_extension = extension
        .strip_prefix(MODULE_EXTENSION_MARKS)
        .unwrap_or(extension);

    SCRIPT_EXTENSIONS.contains(&script_extension)
        && TEST_FILE_MARKS.iter().any(|mark| stem.ends_with(mark))
}
