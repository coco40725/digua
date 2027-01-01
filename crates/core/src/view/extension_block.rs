const GROUPING_PREFIX: &str = "<G>$";
const EXTENSION_MARK: &str = ".extension(";

/// C# 型別路徑去掉 extension 區塊的編譯器名稱（`<G>$…`），留下包住它的 static class。
#[must_use]
pub fn strip_extension_block(type_path: &str) -> &str {
    match type_path.rsplit_once('.') {
        Some((owner, last)) if last.starts_with(GROUPING_PREFIX) => owner,
        _ => type_path,
    }
}

/// 成員路徑裡每一段 extension 區塊的編譯器名稱都拿掉，例如 `Ns.Judge.<G>$AB.Asks` 變成 `Ns.Judge.Asks`。
#[must_use]
pub fn remove_extension_segments(member_path: &str) -> String {
    let segments: Vec<&str> = member_path
        .split('.')
        .filter(|segment| !segment.starts_with(GROUPING_PREFIX))
        .collect();

    segments.join(".")
}

/// symbol 名稱是 `型別.extension(接收型別).成員` 時，回傳 `extension(接收型別).成員` 那一段。
#[must_use]
pub fn find_extension_member(name: &str) -> Option<&str> {
    let position = name.find(EXTENSION_MARK)?;

    name.get(position + 1..)
}

/// 功能：MR 審核的畫布
/// 規則：C# 的 `extension` 區塊算在包住它的類別上，不露出編譯器產生的名稱
#[cfg(test)]
mod extension_members_tests {
    use super::{find_extension_member, remove_extension_segments, strip_extension_block};

    /// 區塊裡的成員歸到 `AbnormalJudge`
    #[test]
    fn extension_block_type_folds_into_its_static_class() {
        assert_eq!(
            strip_extension_block("Ims.Forms.AbnormalJudge.<G>$B2AB8AB5"),
            "Ims.Forms.AbnormalJudge"
        );
    }

    /// 一般的巢狀類別 `Outer.Inner` 照原樣，不會被併掉
    #[test]
    fn ordinary_nested_type_is_kept() {
        assert_eq!(
            strip_extension_block("Ims.Forms.Outer.Inner"),
            "Ims.Forms.Outer.Inner"
        );
    }

    /// 成員的完整名稱只寫 `AbnormalJudge.AsksRule`，中間那段編譯器名稱拿掉
    #[test]
    fn member_path_loses_the_compiler_name() {
        assert_eq!(
            remove_extension_segments("Ims.Forms.AbnormalJudge.<G>$B2AB8AB5.AsksRule"),
            "Ims.Forms.AbnormalJudge.AsksRule"
        );
    }

    /// 成員名稱保留它擴充的型別，寫成 `extension(FieldDefinition).AsksRule`
    #[test]
    fn extension_member_keeps_its_receiver() {
        assert_eq!(
            find_extension_member("AbnormalJudge.extension(FieldDefinition).AsksRule"),
            Some("extension(FieldDefinition).AsksRule")
        );
        assert_eq!(find_extension_member("AbnormalJudge.AsksRule"), None);
    }
}
