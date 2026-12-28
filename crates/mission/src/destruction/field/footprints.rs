//! Where the parts stand on the ground, for whoever plans a way round them.
use super::Field;

impl Field {
    /// The footprints of the parts broken since there were `count`, each by its centre and reach.
    pub(crate) fn broken_since(&self, count: usize) -> impl Iterator<Item = [f64; 3]> + '_ {
        self.broken.iter().skip(count).map(|&id| {
            let part = self.parts[usize::from(id)];
            [part.centre[0], part.centre[2], part.reach()]
        })
    }

    /// The footprints of the parts registered since there were `count`, each by its centre and reach.
    pub(crate) fn added_since(&self, count: usize) -> impl Iterator<Item = [f64; 3]> + '_ {
        self.parts.iter().skip(count).map(|part| [part.centre[0], part.centre[2], part.reach()])
    }

    /// The footprints of the bridges' decks, each by its centre and reach.
    pub(crate) fn decks(&self) -> impl Iterator<Item = [f64; 3]> + '_ {
        let decks = self.parts.iter().filter(|part| part.deck());
        decks.map(|part| [part.centre[0], part.centre[2], part.reach()])
    }
}
