#[allow(dead_code, reason = "這個檔只用到其中幾個 helper")]
#[path = "specs/fixtures/extensions.rs"]
mod fixtures;
mod support;

use digua_core::view::{ReportInputs, compose_report_extensions};
use fixtures::{build_inputs, build_shop_snapshot, compose_system_map};

/// 不是規則：計算細節
mod calculations {
    use super::*;

    #[test]
    fn source_url_template_is_passed_through_only_when_given() {
        let snapshot = build_shop_snapshot();
        let template = "https://gitlab.example.com/shop/-/blob/{revision}/{path}#L{line}";
        let without_template = compose_report_extensions(&snapshot, &snapshot, build_inputs());
        let with_template = compose_report_extensions(
            &snapshot,
            &snapshot,
            ReportInputs {
                source_url: Some(template.to_owned()),
                ..build_inputs()
            },
        );

        assert_eq!(without_template.source_url, None);
        assert_eq!(with_template.source_url.as_deref(), Some(template));
    }
}

/// 不是規則：格式契約
mod formats {
    use super::*;

    #[test]
    fn system_map_groups_classes_by_namespace_and_frontend_folder() {
        let snapshot = build_shop_snapshot();

        insta::assert_json_snapshot!(compose_system_map(&snapshot));
    }
}
