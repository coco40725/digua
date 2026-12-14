use std::collections::{BTreeMap, BTreeSet};

use crate::view::architecture::{
    BreakEdge, ClassReference, DependencyEdge, ExternalGroupIndex, ReferenceSite, ReferenceTarget,
    SystemUseKind, UnitTree,
};

#[derive(Default)]
struct EdgeDraft {
    count: usize,
    kinds: BTreeMap<SystemUseKind, usize>,
    reference_ids: Vec<usize>,
}

/// 每一層彙整好的線：key 是展開的單元（最上層是 `None`），值是這層兩端換成單元或外部群組之後的線。
pub struct ScopedEdges {
    drafts_by_scope: BTreeMap<Option<String>, BTreeMap<(String, String), EdgeDraft>>,
}

impl ScopedEdges {
    pub fn new(
        references: &[ClassReference],
        tree: &UnitTree,
        externals: &ExternalGroupIndex,
    ) -> Self {
        let mut scoped_edges = Self {
            drafts_by_scope: BTreeMap::new(),
        };

        for (reference_id, reference) in references.iter().enumerate() {
            scoped_edges.add_reference((reference_id, reference), tree, externals);
        }

        scoped_edges
    }

    pub fn list_edges(&self, scope: Option<&str>) -> Vec<DependencyEdge> {
        let scope_key = scope.map(str::to_owned);
        let drafts = self.drafts_by_scope.get(&scope_key);

        drafts
            .into_iter()
            .flatten()
            .map(|((from, to), draft)| DependencyEdge {
                from: from.clone(),
                to: to.clone(),
                count: draft.count,
                kinds: draft.kinds.clone(),
                in_cycle: false,
                violation: false,
                upward: false,
                rules: BTreeSet::new(),
                violated_rules: BTreeSet::new(),
            })
            .collect()
    }

    pub fn list_sites(
        &self,
        scope: Option<&str>,
        edge: &DependencyEdge,
        references: &[ClassReference],
    ) -> Vec<ReferenceSite> {
        let scope_key = scope.map(str::to_owned);
        let edge_key = (edge.from.clone(), edge.to.clone());
        let draft = self
            .drafts_by_scope
            .get(&scope_key)
            .and_then(|drafts| drafts.get(&edge_key));
        let mut sites: Vec<ReferenceSite> = draft
            .into_iter()
            .flat_map(|draft| &draft.reference_ids)
            .filter_map(|reference_id| references.get(*reference_id)?.site.clone())
            .collect();

        sites.sort();
        sites.dedup();
        sites.truncate(BreakEdge::SITE_LIMIT);

        sites
    }

    pub fn list_class_pairs<'reference>(
        &self,
        scope: Option<&str>,
        edge: &DependencyEdge,
        references: &'reference [ClassReference],
    ) -> Vec<(&'reference str, &'reference str)> {
        let scope_key = scope.map(str::to_owned);
        let edge_key = (edge.from.clone(), edge.to.clone());
        let reference_ids = self
            .drafts_by_scope
            .get(&scope_key)
            .and_then(|drafts| drafts.get(&edge_key))
            .map_or(&[][..], |draft| draft.reference_ids.as_slice());

        reference_ids
            .iter()
            .filter_map(|reference_id| references.get(*reference_id))
            .map(|reference| match &reference.to {
                ReferenceTarget::Class(class_key) => (reference.from.as_str(), class_key.as_str()),
                ReferenceTarget::Table(target) | ReferenceTarget::Service(target) => {
                    (reference.from.as_str(), target.as_str())
                }
            })
            .collect()
    }

    fn add_reference(
        &mut self,
        (reference_id, reference): (usize, &ClassReference),
        tree: &UnitTree,
        externals: &ExternalGroupIndex,
    ) {
        let Some(from_chain) = tree.chains.get(&reference.from) else {
            return;
        };
        let to_end = match &reference.to {
            ReferenceTarget::Class(class_key) => tree.chains.get(class_key).map(ReferenceEnd::Unit),
            outside_target => externals
                .find_group(outside_target)
                .map(ReferenceEnd::External),
        };
        let Some(to_end) = to_end else {
            return;
        };

        let projected_ends: Vec<(Option<&str>, &str, &str)> = list_scopes(from_chain, &to_end)
            .into_iter()
            .filter_map(|scope| {
                let from = locate_chain_end(scope, from_chain, tree)?;

                Some((scope, from, to_end.locate(scope, tree)?))
            })
            .collect();

        for projected_end in projected_ends {
            self.add_edge(projected_end, (reference_id, reference.kind));
        }
    }

    fn add_edge(
        &mut self,
        (scope, from, to): (Option<&str>, &str, &str),
        (reference_id, kind): (usize, SystemUseKind),
    ) {
        if from == to {
            return;
        }

        let draft = self
            .drafts_by_scope
            .entry(scope.map(str::to_owned))
            .or_default()
            .entry((from.to_owned(), to.to_owned()))
            .or_default();

        draft.count += 1;
        *draft.kinds.entry(kind).or_default() += 1;
        draft.reference_ids.push(reference_id);
    }
}

enum ReferenceEnd<'tree> {
    Unit(&'tree Vec<String>),
    External(&'tree str),
}

impl ReferenceEnd<'_> {
    fn locate<'chain>(
        &'chain self,
        scope: Option<&str>,
        tree: &'chain UnitTree,
    ) -> Option<&'chain str> {
        match self {
            Self::Unit(chain) => locate_chain_end(scope, chain, tree),
            Self::External(group_id) => Some(group_id),
        }
    }
}

fn list_scopes<'chain>(
    from_chain: &'chain [String],
    to_end: &ReferenceEnd<'chain>,
) -> BTreeSet<Option<&'chain str>> {
    let to_groups: &[String] = match to_end {
        ReferenceEnd::Unit(chain) => list_groups(chain),
        ReferenceEnd::External(_) => &[],
    };
    let group_scopes = list_groups(from_chain)
        .iter()
        .chain(to_groups)
        .map(|group_id| Some(group_id.as_str()));

    std::iter::once(None).chain(group_scopes).collect()
}

fn list_groups(chain: &[String]) -> &[String] {
    chain.split_last().map_or(&[], |(_, groups)| groups)
}

fn locate_chain_end<'chain>(
    scope: Option<&str>,
    chain: &'chain [String],
    tree: &UnitTree,
) -> Option<&'chain str> {
    let Some(scope_id) = scope else {
        return chain.first().map(String::as_str);
    };

    if let Some(position) = chain.iter().position(|unit_id| unit_id == scope_id) {
        return chain.get(position + 1).map(String::as_str);
    }

    let scope_chain = tree.chains.get(scope_id)?;
    let shared_length = chain
        .iter()
        .zip(scope_chain)
        .take_while(|(unit_id, scope_unit_id)| unit_id == scope_unit_id)
        .count();

    chain.get(shared_length).map(String::as_str)
}
