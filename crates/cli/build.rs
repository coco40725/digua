#![allow(clippy::disallowed_methods)]

use std::hash::{DefaultHasher, Hasher};
use std::path::{Path, PathBuf};

const ANALYZER_INPUTS: [&str; 6] = [
    "src",
    "Cargo.toml",
    "../core/src",
    "../core/Cargo.toml",
    "../../schemas",
    "../../Cargo.lock",
];

fn main() {
    let mut source_hasher = DefaultHasher::new();

    source_hasher.write(env!("CARGO_PKG_VERSION").as_bytes());

    for analyzer_input in ANALYZER_INPUTS {
        println!("cargo::rerun-if-changed={analyzer_input}");
        write_input(&mut source_hasher, Path::new(analyzer_input));
    }

    let source_fingerprint = source_hasher.finish();

    println!("cargo::rustc-env=DIGUA_SOURCE_FINGERPRINT={source_fingerprint:016x}");
}

fn write_input(source_hasher: &mut DefaultHasher, analyzer_input: &Path) {
    let mut input_files = Vec::new();

    walk_files(analyzer_input, &mut input_files);
    input_files.sort();

    for input_file in input_files {
        let file_bytes = std::fs::read(&input_file).unwrap_or_default();

        source_hasher.write(input_file.to_string_lossy().as_bytes());
        source_hasher.write_usize(file_bytes.len());
        source_hasher.write(&file_bytes);
    }
}

fn walk_files(input_path: &Path, input_files: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(input_path) else {
        if input_path.is_file() {
            input_files.push(input_path.to_path_buf());
        }

        return;
    };

    for entry in entries.flatten() {
        walk_files(&entry.path(), input_files);
    }
}
