//! 不是規則：計算細節

use digua_core::query::format_utc_timestamp;

#[test]
fn seconds_since_epoch_become_an_rfc3339_utc_string() {
    assert_eq!(format_utc_timestamp(0), "1970-01-01T00:00:00Z");
    assert_eq!(format_utc_timestamp(1_765_188_000), "2025-12-08T10:00:00Z");
    assert_eq!(format_utc_timestamp(951_782_400), "2000-02-29T00:00:00Z");
    assert_eq!(format_utc_timestamp(1_798_761_599), "2026-12-31T23:59:59Z");
}
