use std::ffi::OsString;
use std::path::{Path, PathBuf};

#[cfg(not(windows))]
pub const FILESYSTEM_ROOT: &str = "/";
#[cfg(windows)]
pub const FILESYSTEM_ROOT: &str = "C:\\";

pub fn create_absolute_path(relative_path: &str) -> PathBuf {
    Path::new(FILESYSTEM_ROOT).join(relative_path)
}

pub fn create_absolute_variable(relative_path: &str) -> OsString {
    create_absolute_path(relative_path).into_os_string()
}
