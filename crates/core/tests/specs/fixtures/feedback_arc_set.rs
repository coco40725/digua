use digua_core::view::architecture::WeightedArc;

pub fn create_arc(from: usize, to: usize, weight: usize) -> WeightedArc {
    WeightedArc { from, to, weight }
}
