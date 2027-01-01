use digua_core::schema::Snapshot;

use crate::support::{build_db_access, build_snapshot, build_symbol};

pub const REPOSITORY: &str = "cs:Shop:M:Shop.OrderRepository.SaveAsync";

pub fn build_sql_snapshot(statements: &[&str]) -> Snapshot {
    let mut snapshot = build_snapshot(vec![build_symbol(REPOSITORY, "same")], Vec::new());

    snapshot.db_access = statements
        .iter()
        .map(|sql| build_db_access(REPOSITORY, sql))
        .collect();

    snapshot
}
