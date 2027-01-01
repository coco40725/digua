use std::hash::{DefaultHasher, Hasher};
use std::path::Path;
use std::sync::{Arc, OnceLock};
use std::time::UNIX_EPOCH;

use crate::extractor_paths::ExtractorPaths;
use crate::report_source::DIGUA_VERSION;
use crate::runner::ExtractorRuntime;
#[cfg(test)]
use std::path::PathBuf;

const SOURCE_FINGERPRINT: &str = env!("DIGUA_SOURCE_FINGERPRINT");

pub type RuntimeVersionLoader = dyn Fn(ExtractorRuntime) -> Option<String> + Send + Sync;

/// 判斷快取能不能重用的分析程式指紋：版本號、編進執行檔的原始碼、找到的 extractor 檔案、跑它們的 dotnet 和 node 版本。
/// 後兩段另外是抽快照的指紋，只改 digua 本身時快照照樣能用。
#[derive(Clone)]
pub struct AnalyzerFingerprint {
    pub extractors: ExtractorPaths,
    load_runtime_version: Arc<RuntimeVersionLoader>,
    runtime_fingerprint: Arc<OnceLock<u64>>,
}

impl AnalyzerFingerprint {
    pub fn new(
        extractors: ExtractorPaths,
        load_runtime_version: Arc<RuntimeVersionLoader>,
    ) -> Self {
        Self {
            extractors,
            load_runtime_version,
            runtime_fingerprint: Arc::new(OnceLock::new()),
        }
    }

    pub fn compute(&self) -> String {
        let extraction_fingerprint = self.compute_extraction();

        format!("{DIGUA_VERSION}+{SOURCE_FINGERPRINT}.{extraction_fingerprint}")
    }

    pub fn compute_extraction(&self) -> String {
        let runtime_fingerprint = *self
            .runtime_fingerprint
            .get_or_init(|| self.compute_runtime_fingerprint());
        let mut extractor_hasher = DefaultHasher::new();

        write_extractor(&mut extractor_hasher, self.extractors.csharp.as_deref());
        write_extractor(&mut extractor_hasher, self.extractors.typescript.as_deref());

        let extractor_fingerprint = extractor_hasher.finish();

        format!("{extractor_fingerprint:016x}.{runtime_fingerprint:016x}")
    }

    fn compute_runtime_fingerprint(&self) -> u64 {
        let mut runtime_hasher = DefaultHasher::new();
        let runtimes = [
            (ExtractorRuntime::Dotnet, self.extractors.csharp.is_some()),
            (ExtractorRuntime::Node, self.extractors.typescript.is_some()),
        ];

        for (runtime, is_used) in runtimes {
            let version_report = is_used
                .then(|| (self.load_runtime_version)(runtime))
                .flatten();

            write_runtime(&mut runtime_hasher, version_report.as_deref());
        }

        runtime_hasher.finish()
    }
}

fn write_runtime(runtime_hasher: &mut DefaultHasher, version_report: Option<&str>) {
    let Some(known_version) = version_report else {
        runtime_hasher.write_u8(0);

        return;
    };

    runtime_hasher.write_u8(1);
    runtime_hasher.write(known_version.as_bytes());
    runtime_hasher.write_u8(0xff);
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
fn create_fingerprint(extractors: ExtractorPaths, version: Option<&str>) -> AnalyzerFingerprint {
    let answered_version = version.map(str::to_owned);

    AnalyzerFingerprint::new(
        extractors,
        Arc::new(move |_runtime| answered_version.clone()),
    )
}

#[cfg(test)]
fn list_both_extractors() -> ExtractorPaths {
    ExtractorPaths {
        csharp: Some(PathBuf::from("/nowhere/digua-extractor-csharp.dll")),
        typescript: Some(PathBuf::from("/nowhere/digua-extractor-typescript.cjs")),
    }
}

/// 功能：執行和取消分析
/// 規則：digua、extractor、Node 或 .NET 換版後，同樣的 commit 會重新分析
#[cfg(test)]
mod analyzer_versions_tests {
    use std::time::{Duration, SystemTime};

    use super::*;

    /// extractor 檔案大小一樣、只有時間變新，也算換版
    #[test]
    fn a_rebuilt_extractor_changes_the_fingerprint() {
        let folder = tempfile::tempdir().unwrap();
        let csharp = folder.path().join("digua-extractor-csharp.dll");
        let fingerprint = create_fingerprint(
            ExtractorPaths {
                csharp: Some(csharp.clone()),
                typescript: None,
            },
            Some("10.0.100"),
        );

        write_extractor_file(&csharp, "old", UNIX_EPOCH + Duration::from_secs(100));

        let before_rebuild = fingerprint.compute();

        write_extractor_file(&csharp, "new", UNIX_EPOCH + Duration::from_secs(200));

        assert_ne!(fingerprint.compute(), before_rebuild);
    }

    /// 升級或移除 Node、.NET 都算換版，裝回原版就恢復
    #[test]
    fn an_upgraded_or_missing_runtime_changes_the_fingerprint() {
        let before_upgrade = create_fingerprint(list_both_extractors(), Some("10.0.100")).compute();
        let after_upgrade = create_fingerprint(list_both_extractors(), Some("10.0.101")).compute();
        let uninstalled = create_fingerprint(list_both_extractors(), None).compute();
        let reinstalled = create_fingerprint(list_both_extractors(), Some("10.0.100")).compute();

        assert_ne!(after_upgrade, before_upgrade);
        assert_ne!(uninstalled, before_upgrade);
        assert_eq!(reinstalled, before_upgrade);
    }

    /// 多找到一個 extractor 也算換版
    #[test]
    fn finding_another_extractor_changes_the_fingerprint() {
        let folder = tempfile::tempdir().unwrap();
        let typescript = folder.path().join("digua-extractor-typescript.cjs");
        let without_typescript = create_fingerprint(ExtractorPaths::default(), None).compute();

        write_extractor_file(&typescript, "built", UNIX_EPOCH + Duration::from_secs(100));

        let with_typescript = create_fingerprint(
            ExtractorPaths {
                csharp: None,
                typescript: Some(typescript),
            },
            None,
        )
        .compute();

        assert_ne!(with_typescript, without_typescript);
    }

    /// extractor、Node、.NET 都沒換時，算出來的版本標記不變，做好的報告可以沿用
    #[test]
    fn the_fingerprint_stays_while_the_extractors_stay() {
        let folder = tempfile::tempdir().unwrap();
        let typescript = folder.path().join("digua-extractor-typescript.cjs");
        let fingerprint = create_fingerprint(
            ExtractorPaths {
                csharp: None,
                typescript: Some(typescript.clone()),
            },
            Some("v22.1.0"),
        );

        write_extractor_file(&typescript, "old", UNIX_EPOCH + Duration::from_secs(100));

        assert_eq!(fingerprint.compute(), fingerprint.compute());
    }

    fn write_extractor_file(path: &Path, contents: &str, modified: SystemTime) {
        std::fs::write(path, contents).unwrap();
        std::fs::File::options()
            .write(true)
            .open(path)
            .unwrap()
            .set_modified(modified)
            .unwrap();
    }
}

/// 不是規則：計算細節
#[cfg(test)]
mod calculation_tests {
    use std::path::PathBuf;
    use std::sync::Mutex;

    use super::*;

    #[test]
    fn the_extraction_fingerprint_leaves_out_digua_itself() {
        let fingerprint = create_fingerprint(list_both_extractors(), Some("10.0.100"));
        let extraction_fingerprint = fingerprint.compute_extraction();

        assert_eq!(
            fingerprint.compute(),
            format!("{DIGUA_VERSION}+{SOURCE_FINGERPRINT}.{extraction_fingerprint}")
        );
        assert!(!extraction_fingerprint.contains(SOURCE_FINGERPRINT));
    }

    #[test]
    fn runtimes_are_asked_once_and_only_for_the_extractors_found() {
        let asked_runtimes = Arc::new(Mutex::new(Vec::new()));
        let recorded_runtimes = Arc::clone(&asked_runtimes);
        let fingerprint = AnalyzerFingerprint::new(
            ExtractorPaths {
                csharp: None,
                typescript: Some(PathBuf::from("/nowhere/digua-extractor-typescript.cjs")),
            },
            Arc::new(move |runtime| {
                recorded_runtimes.lock().unwrap().push(runtime);

                Some("v22.1.0".to_owned())
            }),
        );
        let shared_copy = fingerprint.clone();

        fingerprint.compute();
        shared_copy.compute();
        fingerprint.compute();

        assert_eq!(*asked_runtimes.lock().unwrap(), [ExtractorRuntime::Node]);
    }
}
