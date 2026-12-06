use digua_core::comment::{REPORT_MARKER, compose_comment, find_marked_comment};

#[test]
fn comment_starts_with_the_marker_and_ends_with_the_artifact_link() {
    let comment = compose_comment("# 報告", Some("https://ci.example/artifacts"), 10_000);

    assert!(comment.starts_with(REPORT_MARKER), "{comment}");
    assert!(
        comment.ends_with("完整報告：https://ci.example/artifacts"),
        "{comment}"
    );
}

#[test]
fn long_summary_is_cut_to_the_limit_without_splitting_a_character() {
    let summary = "影響".repeat(5_000);
    let comment = compose_comment(&summary, Some("https://ci.example/artifacts"), 2_000);

    assert!(comment.len() <= 2_000, "{}", comment.len());
    assert!(comment.contains("報告太長，後面省略"), "{comment}");
    assert!(
        comment.ends_with("完整報告：https://ci.example/artifacts"),
        "{comment}"
    );
}

#[test]
fn short_summary_is_kept_whole() {
    let comment = compose_comment("# 報告", None, 10_000);

    assert_eq!(comment, format!("{REPORT_MARKER}\n# 報告"));
}

#[test]
fn marked_comment_is_found_and_other_comments_are_ignored() {
    let comments = vec![
        ("11".to_owned(), "LGTM".to_owned()),
        ("12".to_owned(), format!("{REPORT_MARKER}\n# 舊報告")),
    ];

    assert_eq!(find_marked_comment(&comments), Some("12"));
    assert_eq!(find_marked_comment(&comments[..1]), None);
}
