//! 功能：MR 審核的畫布
//! 規則：每個改動只附上自己那段程式的差異，刪掉的方法用舊版本的行號切

use digua_core::view::{ReportInputs, compose_report_extensions};

use crate::fixtures::extensions::{ORDER_SERVICE_DIFF, SERVICE, build_inputs, build_shop_snapshot};

/// 同一個檔案改了兩個方法，更新訂單的差異裡沒有另一個方法的改動
#[test]
fn diff_of_a_changed_symbol_keeps_only_its_own_lines() {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();
    let service = head
        .symbols
        .iter_mut()
        .find(|symbol| symbol.id == SERVICE)
        .unwrap();

    service.body_hash = "changed".to_owned();
    service.location.start_line = 7;
    service.location.end_line = 11;

    let extensions = compose_report_extensions(
        &base,
        &head,
        ReportInputs {
            repository_diff: ORDER_SERVICE_DIFF.to_owned(),
            ..build_inputs()
        },
    );

    assert_eq!(
        extensions.diffs.get(SERVICE).map(String::as_str),
        Some(
            "@@ -7,4 +7,5 @@\n     public Task UpdateAsync(int id)\n     {\n-        return repository.SaveAsync(id);\n+        Validate(id);\n+        return repository.SaveAsync(id);\n     }"
        )
    );
    assert_eq!(extensions.diffs.len(), 1);
}

/// 被刪的方法上面還有別的改動，切出來的仍然是它自己那一段
#[test]
fn removed_symbol_below_an_earlier_change_uses_old_line_numbers() {
    let base = build_shop_snapshot();
    let mut head = build_shop_snapshot();
    let mut base_with_service = base.clone();
    let service = base_with_service
        .symbols
        .iter_mut()
        .find(|symbol| symbol.id == SERVICE)
        .unwrap();

    service.location.start_line = 7;
    service.location.end_line = 10;
    head.symbols.retain(|symbol| symbol.id != SERVICE);

    let extensions = compose_report_extensions(
        &base_with_service,
        &head,
        ReportInputs {
            repository_diff: ORDER_SERVICE_DIFF.to_owned(),
            ..build_inputs()
        },
    );

    assert_eq!(
        extensions.diffs.get(SERVICE).map(String::as_str),
        Some(
            "@@ -7,4 +7,5 @@\n     public Task UpdateAsync(int id)\n     {\n-        return repository.SaveAsync(id);\n+        Validate(id);\n+        return repository.SaveAsync(id);\n     }"
        )
    );
}
