use std::collections::BTreeMap;

use crate::impact::{CalleeIndex, CallerIndex};
use crate::link::{LinkedRequests, link_requests};
use crate::schema::{Edge, Entrypoint, Snapshot, Symbol};

/// 一個版本可以拿來追蹤的圖：symbol、邊（含接上的前端請求）、入口、送出的 SQL。
pub struct TracedGraph {
    pub symbols_by_id: BTreeMap<String, Symbol>,
    pub edges: Vec<Edge>,
    pub callers: CallerIndex,
    pub callees: CalleeIndex,
    pub entrypoints_by_id: BTreeMap<String, Entrypoint>,
    pub sql_by_symbol: BTreeMap<String, Vec<String>>,
    pub linked_requests: LinkedRequests,
}

impl TracedGraph {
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
            callers: CallerIndex::new(&edges),
            callees: CalleeIndex::new(&edges),
            edges,
            entrypoints_by_id,
            sql_by_symbol: group_sql(snapshot),
            linked_requests,
        }
    }

    #[must_use]
    pub fn find_name(&self, id: &str) -> Option<&str> {
        self.symbols_by_id
            .get(id)
            .map(|symbol| symbol.name.as_str())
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
