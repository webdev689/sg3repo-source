//! What an Expedition asks of the parts of the site it is fought in.
use super::{Field, Kind, Part};

impl Field {
    /// Where the last pressure pane broken since there were `count` stood. A pane is known by how high its bay is.
    pub(crate) fn broken_pane(&self, count: usize) -> Option<[f64; 2]> {
        self.broken.iter().skip(count).rev().find_map(|&id| {
            let part = self.parts[usize::from(id)];
            let pane = part.kind == Kind::Bay && (part.bounds.high - 4.59).abs() < 0.005;
            pane.then_some([part.centre[0], part.centre[2]])
        })
    }

    /// Expedition cover. Never ram an objective door, post or supporting deck.
    pub(crate) fn sacrificial(&self, id: usize) -> bool {
        self.parts.get(id).is_some_and(|part| part.kind == Kind::Bay && part.state.hp > 0)
    }

    /// The first solid blocking an approach. Its oriented bounds let a wide
    /// creature find a corner without searching the entire neighbourhood.
    pub(crate) fn obstruction(&self, eye: [f64; 3], ray: [f64; 3]) -> Option<Part> {
        self.nearest(eye, ray, 1.).map(|(id, _)| self.parts[id])
    }
}
