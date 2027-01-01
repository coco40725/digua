//! 功能：用指令查報告
//! 規則：列出測到這個機制的測試檔

use crate::fixtures::mechanism::build_answer;

/// 查草稿，列出 `src/drafts.test.ts`
#[test]
fn tests_that_cover_a_mechanism_file_are_listed() {
    let mechanism = build_answer("channel:app.*.draft");
    let test_paths: Vec<&str> = mechanism
        .tests
        .iter()
        .map(|test| test.path.as_str())
        .collect();

    assert_eq!(test_paths, vec!["src/drafts.test.ts"]);
}
