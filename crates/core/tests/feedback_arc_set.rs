use std::collections::BTreeSet;

use digua_core::view::architecture::{FeedbackArcSet, WeightedArc};

const PAIRS_OF_FOUR: [(usize, usize); 12] = [
    (0, 1),
    (0, 2),
    (0, 3),
    (1, 0),
    (1, 2),
    (1, 3),
    (2, 0),
    (2, 1),
    (2, 3),
    (3, 0),
    (3, 1),
    (3, 2),
];
const WEIGHT_PATTERN: [usize; 12] = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8];

fn create_arc(from: usize, to: usize, weight: usize) -> WeightedArc {
    WeightedArc { from, to, weight }
}

fn is_acyclic(node_count: usize, arcs: &[WeightedArc], removed: &BTreeSet<usize>) -> bool {
    let kept: Vec<&WeightedArc> = arcs
        .iter()
        .enumerate()
        .filter(|(arc_id, _)| !removed.contains(arc_id))
        .map(|(_, kept_arc)| kept_arc)
        .collect();
    let mut remaining: BTreeSet<usize> = (0..node_count).collect();

    while let Some(source) = find_source(&remaining, &kept) {
        remaining.remove(&source);
    }

    remaining.is_empty()
}

fn find_source(remaining: &BTreeSet<usize>, kept: &[&WeightedArc]) -> Option<usize> {
    remaining.iter().copied().find(|node| {
        !kept
            .iter()
            .any(|kept_arc| kept_arc.to == *node && remaining.contains(&kept_arc.from))
    })
}

fn compute_weight(arcs: &[WeightedArc], arc_ids: &BTreeSet<usize>) -> usize {
    arc_ids.iter().map(|arc_id| arcs[*arc_id].weight).sum()
}

fn find_lightest_break_by_brute_force(node_count: usize, arcs: &[WeightedArc]) -> usize {
    (0_usize..1 << arcs.len())
        .map(|mask| -> BTreeSet<usize> {
            (0..arcs.len())
                .filter(|arc_id| mask & (1 << arc_id) != 0)
                .collect()
        })
        .filter(|removed| is_acyclic(node_count, arcs, removed))
        .map(|removed| compute_weight(arcs, &removed))
        .min()
        .unwrap_or(0)
}

fn build_four_node_graph(mask: usize) -> Vec<WeightedArc> {
    PAIRS_OF_FOUR
        .iter()
        .zip(WEIGHT_PATTERN)
        .enumerate()
        .filter(|(pair_id, _)| mask & (1 << pair_id) != 0)
        .map(|(_, ((from, to), weight))| create_arc(*from, *to, weight))
        .collect()
}

fn build_scrambled_graph(node_count: usize, seed: u64) -> Vec<WeightedArc> {
    let pairs = (0..node_count)
        .flat_map(|from| (0..node_count).map(move |to| (from, to)))
        .filter(|(from, to)| from != to);
    let mut state = seed;
    let mut arcs = Vec::new();

    for (from, to) in pairs {
        state = state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1);

        if (state >> 33).is_multiple_of(4) {
            let weight = usize::try_from((state >> 40) % 50).unwrap_or(0) + 1;

            arcs.push(create_arc(from, to, weight));
        }
    }

    arcs
}

#[test]
fn two_units_using_each_other_drop_the_lighter_direction() {
    let arcs = [create_arc(0, 1, 209), create_arc(1, 0, 1)];
    let arc_set = FeedbackArcSet::new(2, &arcs);

    assert_eq!(arc_set.arcs, [1]);
    assert!(arc_set.exact);
}

#[test]
fn one_heavier_shared_edge_beats_two_light_edges() {
    let arcs = [
        create_arc(0, 1, 3),
        create_arc(1, 0, 2),
        create_arc(1, 2, 5),
        create_arc(2, 0, 2),
    ];
    let arc_set = FeedbackArcSet::new(3, &arcs);

    assert_eq!(arc_set.arcs, [0]);
}

#[test]
fn small_cycles_get_the_lightest_break_brute_force_finds() {
    for mask in (0_usize..1 << PAIRS_OF_FOUR.len()).step_by(7) {
        let arcs = build_four_node_graph(mask);
        let arc_set = FeedbackArcSet::new(4, &arcs);
        let removed: BTreeSet<usize> = arc_set.arcs.iter().copied().collect();

        assert!(is_acyclic(4, &arcs, &removed), "mask {mask}");
        assert_eq!(
            compute_weight(&arcs, &removed),
            find_lightest_break_by_brute_force(4, &arcs),
            "mask {mask}"
        );
    }
}

#[test]
fn large_cycles_get_a_minimal_break_within_half_of_all_references() {
    for seed in 1..=8 {
        let node_count = 12 + usize::try_from(seed).unwrap() * 3;
        let arcs = build_scrambled_graph(node_count, seed);
        let arc_set = FeedbackArcSet::new(node_count, &arcs);
        let removed: BTreeSet<usize> = arc_set.arcs.iter().copied().collect();
        let total: usize = arcs.iter().map(|each| each.weight).sum();

        assert!(!arc_set.exact);
        assert!(is_acyclic(node_count, &arcs, &removed), "seed {seed}");
        assert!(compute_weight(&arcs, &removed) * 2 <= total, "seed {seed}");

        for arc_id in &removed {
            let mut restored = removed.clone();

            restored.remove(arc_id);

            assert!(
                !is_acyclic(node_count, &arcs, &restored),
                "seed {seed} arc {arc_id}"
            );
        }
    }
}

#[test]
fn twelve_units_are_still_solved_exactly_and_thirteen_are_not() {
    let ring = |node_count: usize| -> Vec<WeightedArc> {
        (0..node_count)
            .map(|from| create_arc(from, (from + 1) % node_count, if from == 5 { 1 } else { 9 }))
            .collect()
    };

    assert!(FeedbackArcSet::new(12, &ring(12)).exact);
    assert_eq!(FeedbackArcSet::new(12, &ring(12)).arcs, [5]);
    assert!(!FeedbackArcSet::new(13, &ring(13)).exact);
}
