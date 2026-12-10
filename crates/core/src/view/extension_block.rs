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

#[cfg(test)]
mod tests {
    use super::{find_extension_member, remove_extension_segments, strip_extension_block};

    #[test]
    fn extension_block_type_folds_into_its_static_class() {
        assert_eq!(
            strip_extension_block("Ims.Forms.AbnormalJudge.<G>$B2AB8AB5"),
            "Ims.Forms.AbnormalJudge"
        );
    }

    #[test]
    fn ordinary_nested_type_is_kept() {
        assert_eq!(
            strip_extension_block("Ims.Forms.Outer.Inner"),
            "Ims.Forms.Outer.Inner"
        );
    }

    #[test]
    fn member_path_loses_the_compiler_name() {
        assert_eq!(
            remove_extension_segments("Ims.Forms.AbnormalJudge.<G>$B2AB8AB5.AsksRule"),
            "Ims.Forms.AbnormalJudge.AsksRule"
        );
    }

    #[test]
    fn extension_member_keeps_its_receiver() {
        assert_eq!(
            find_extension_member("AbnormalJudge.extension(FieldDefinition).AsksRule"),
            Some("extension(FieldDefinition).AsksRule")
        );
        assert_eq!(find_extension_member("AbnormalJudge.AsksRule"), None);
    }
}
