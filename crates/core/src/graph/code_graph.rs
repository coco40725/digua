use std::collections::BTreeMap;

use crate::graph::{CalleeIndex, CallerIndex, TableAliases};
use crate::link::{LinkedRequests, link_requests};
use crate::schema::{Dispatch, Edge, Entrypoint, Snapshot, Symbol};

/// 一個版本可以拿來追蹤的圖：symbol、邊（含接上的前端請求）、介面呼叫實際執行的成員、入口、送出的 SQL、它經過的 `DbSet`，
/// 以及表名該用哪個寫法。
pub struct CodeGraph {
    pub symbols_by_id: BTreeMap<String, Symbol>,
    pub edges: Vec<Edge>,
    pub dispatches: Vec<Dispatch>,
    pub callers: CallerIndex,
    pub callees: CalleeIndex,
    pub entrypoints_by_id: BTreeMap<String, Entrypoint>,
    pub sql_by_symbol: BTreeMap<String, Vec<String>>,
    pub db_sets_by_access: BTreeMap<(String, String), String>,
    pub linked_requests: LinkedRequests,
    pub table_aliases: TableAliases,
}

impl CodeGraph {
    #[must_use]
    pub fn new(snapshot: &Snapshot) -> Self {
        let entrypoints_by_id = snapshot
            .symbols
            .iter()
            .filter_map(|symbol| Some((symbol.id.clone(), symbol.entrypoint.clone()?)))
            .collect();
        let symbols_by_id = snapshot
            .symbols
            .iter()
            .map(|symbol| (symbol.id.clone(), symbol.clone()))
            .collect();
        let linked_requests = link_requests(snapshot);
        let edges: Vec<Edge> = snapshot
            .edges
            .iter()
            .chain(&linked_requests.edges)
            .cloned()
            .collect();

        Self {
            symbols_by_id,
            callers: CallerIndex::new(&edges, &snapshot.dispatches),
            callees: CalleeIndex::new(&edges, &snapshot.dispatches),
            edges,
            dispatches: snapshot.dispatches.clone(),
            entrypoints_by_id,
            sql_by_symbol: group_sql(snapshot),
            db_sets_by_access: group_db_sets(snapshot),
            linked_requests,
            table_aliases: TableAliases::default(),
        }
    }

    #[must_use]
    pub fn find_name(&self, id: &str) -> Option<&str> {
        self.symbols_by_id
            .get(id)
            .map(|symbol| symbol.name.as_str())
    }

    #[must_use]
    pub fn find_db_set(&self, symbol_id: &str, sql: &str) -> Option<&str> {
        self.db_sets_by_access
            .get(&(symbol_id.to_owned(), sql.to_owned()))
            .map(String::as_str)
    }

    #[must_use]
    pub fn is_db_set(&self, id: &str) -> bool {
        self.db_sets_by_access
            .values()
            .any(|db_set_id| db_set_id == id)
    }
}

fn group_sql(snapshot: &Snapshot) -> BTreeMap<String, Vec<String>> {
    let mut sql_by_symbol: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for access in &snapshot.db_access {
        sql_by_symbol
            .entry(access.from.clone())
            .or_default()
            .push(access.sql.clone());
    }

    sql_by_symbol
}

fn group_db_sets(snapshot: &Snapshot) -> BTreeMap<(String, String), String> {
    snapshot
        .db_access
        .iter()
        .filter_map(|access| {
            let db_set_id = access.via.clone()?;

            Some(((access.from.clone(), access.sql.clone()), db_set_id))
        })
        .collect()
}
