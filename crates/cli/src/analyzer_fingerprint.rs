use std::hash::{DefaultHasher, Hasher};
use std::path::Path;
use std::time::UNIX_EPOCH;

use crate::extractor_paths::ExtractorPaths;
use crate::report_source::DIGUA_VERSION;

const SOURCE_FINGERPRINT: &str = env!("DIGUA_SOURCE_FINGERPRINT");

/// 這次分析用到的程式的指紋：版本號、編進執行檔的 analyzer 原始碼、找到的兩個 extractor 檔案。
pub fn compute_analyzer_fingerprint(extractors: &ExtractorPaths) -> String {
    let mut extractor_hasher = DefaultHasher::new();

    write_extractor(&mut extractor_hasher, extractors.csharp.as_deref());
    write_extractor(&mut extractor_hasher, extractors.typescript.as_deref());

    let extractor_fingerprint = extractor_hasher.finish();

    format!("{DIGUA_VERSION}+{SOURCE_FINGERPRINT}.{extractor_fingerprint:016x}")
}

fn write_extractor(extractor_hasher: &mut DefaultHasher, extractor: Option<&Path>) {
    let Some(extractor_path) = extractor else {
        extractor_hasher.write_u8(0);

        return;
    };
    let metadata = std::fs::metadata(extractor_path).ok();
    let modified_nanos = metadata
        .as_ref()
        .and_then(|known| known.modified().ok())
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |elapsed| elapsed.as_nanos());

    extractor_hasher.write_u8(1);
    extractor_hasher.write(extractor_path.to_string_lossy().as_bytes());
    extractor_hasher.write_u64(metadata.map_or(0, |known| known.len()));
    extractor_hasher.write_u128(modified_nanos);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, SystemTime};

    fn write_extractor_file(path: &Path, contents: &str, modified: SystemTime) {
        std::fs::write(path, contents).unwrap();
        std::fs::File::options()
            .write(true)
            .open(path)
            .unwrap()
            .set_modified(modified)
            .unwrap();
    }

    #[test]
    fn the_fingerprint_starts_with_the_human_version() {
        let fingerprint = compute_analyzer_fingerprint(&ExtractorPaths::default());

        assert!(fingerprint.starts_with(&format!("{DIGUA_VERSION}+{SOURCE_FINGERPRINT}.")));
    }

    #[test]
    fn the_fingerprint_stays_while_the_extractors_stay() {
        let folder = tempfile::tempdir().unwrap();
        let typescript = folder.path().join("digua-extractor-typescript.cjs");
        let extractors = ExtractorPaths {
            csharp: None,
            typescript: Some(typescript.clone()),
        };

        write_extractor_file(&typescript, "old", UNIX_EPOCH + Duration::from_secs(100));

        assert_eq!(
            compute_analyzer_fingerprint(&extractors),
            compute_analyzer_fingerprint(&extractors)
        );
    }

    #[test]
    fn a_rebuilt_extractor_changes_the_fingerprint() {
        let folder = tempfile::tempdir().unwrap();
        let csharp = folder.path().join("digua-extractor-csharp.dll");
        let extractors = ExtractorPaths {
            csharp: Some(csharp.clone()),
            typescript: None,
        };

        write_extractor_file(&csharp, "old", UNIX_EPOCH + Duration::from_secs(100));

        let before_rebuild = compute_analyzer_fingerprint(&extractors);

        write_extractor_file(&csharp, "new", UNIX_EPOCH + Duration::from_secs(200));

        assert_ne!(compute_analyzer_fingerprint(&extractors), before_rebuild);
    }

    #[test]
    fn finding_another_extractor_changes_the_fingerprint() {
        let folder = tempfile::tempdir().unwrap();
        let typescript = folder.path().join("digua-extractor-typescript.cjs");
        let without_typescript = compute_analyzer_fingerprint(&ExtractorPaths::default());

        write_extractor_file(&typescript, "built", UNIX_EPOCH + Duration::from_secs(100));

        let with_typescript = compute_analyzer_fingerprint(&ExtractorPaths {
            csharp: None,
            typescript: Some(typescript),
        });

        assert_ne!(with_typescript, without_typescript);
    }
}
