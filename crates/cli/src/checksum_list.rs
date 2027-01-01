use std::fmt::Write as _;
use std::io::Read;
use std::path::Path;

use sha2::{Digest, Sha256};

const READ_CHUNK_BYTES: usize = 64 * 1024;

/// release 附的 `SHA256SUMS`：每個檔名對到的 SHA-256。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ChecksumList {
    pub digests_by_file: Vec<(String, String)>,
}

impl ChecksumList {
    pub fn parse(text: &str) -> Self {
        let digests_by_file = text
            .lines()
            .filter_map(|line| line.split_once(char::is_whitespace))
            .map(|(digest, file_name)| {
                let trimmed_name = file_name.trim().trim_start_matches('*');

                (trimmed_name.to_owned(), digest.to_ascii_lowercase())
            })
            .collect();

        Self { digests_by_file }
    }

    pub fn find_digest(&self, file_name: &str) -> Option<&str> {
        self.digests_by_file
            .iter()
            .find(|(listed_name, _)| listed_name == file_name)
            .map(|(_, digest)| digest.as_str())
    }

    pub fn ensure_matches(&self, file_name: &str, file: &Path) -> Result<(), String> {
        let expected = self
            .find_digest(file_name)
            .ok_or_else(|| format!("SHA256SUMS has no line for {file_name}"))?;
        let actual = compute_sha256(file)?;

        if actual == expected {
            Ok(())
        } else {
            Err(format!(
                "the checksum of {file_name} does not match (expected {expected}, got {actual}); nothing was replaced"
            ))
        }
    }
}

pub fn compute_sha256(file: &Path) -> Result<String, String> {
    let describe_failure =
        |error: std::io::Error| format!("{} could not be read: {error}", file.display());
    let mut reader = std::fs::File::open(file).map_err(describe_failure)?;
    let mut hasher = Sha256::new();
    let mut chunk = vec![0; READ_CHUNK_BYTES];

    loop {
        let read_bytes = reader.read(&mut chunk).map_err(describe_failure)?;

        if read_bytes == 0 {
            break;
        }

        hasher.update(&chunk[..read_bytes]);
    }

    Ok(hasher
        .finalize()
        .iter()
        .fold(String::new(), |mut hex, byte| {
            let _ = write!(hex, "{byte:02x}");

            hex
        }))
}

/// 功能：更新 digua
/// 規則：下載的檔案校驗不對就不更新
#[cfg(test)]
mod checksum_mismatch_tests {
    use super::*;

    const ABC_SHA256: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    /// 校驗碼要跟清單上同名檔案的一樣；清單沒列這個檔案也不行
    #[test]
    fn a_file_matches_only_the_digest_listed_for_its_name() {
        let folder = tempfile::tempdir().unwrap();
        let archive = folder.path().join("digua-linux-x64.tar.gz");

        std::fs::write(&archive, "abc").unwrap();

        let listed = ChecksumList::parse(&format!(
            "{}  digua-linux-x64.tar.gz\n0000  digua-windows-x64.zip\n",
            ABC_SHA256.to_uppercase()
        ));
        let tampered = ChecksumList::parse("0000 *digua-linux-x64.tar.gz\n");

        assert_eq!(
            listed.ensure_matches("digua-linux-x64.tar.gz", &archive),
            Ok(())
        );
        assert!(
            tampered
                .ensure_matches("digua-linux-x64.tar.gz", &archive)
                .is_err()
        );
        assert_eq!(
            listed.ensure_matches("digua-macos-arm64.tar.gz", &archive),
            Err("SHA256SUMS has no line for digua-macos-arm64.tar.gz".to_owned())
        );
    }
}
