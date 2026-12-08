use std::time::{SystemTime, UNIX_EPOCH};

use digua_core::query::format_utc_timestamp;

pub fn read_utc_now() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs());

    format_utc_timestamp(seconds)
}
