//! Terrain is the lowest surface. Above it a column may contain any number of decks and flights.
//! A body can use only the surface under its feet or the next step, never a deck overhead.
use super::{BODY, Land, STEP};
use crate::maths::max;

impl Land {
    pub(crate) fn floor_at(&self, x: f64, z: f64, feet: f64, pad: f64) -> f64 {
        let limit = feet + STEP + 1e-6;
        self.field
            .band(x, z, pad, f64::NEG_INFINITY, limit)
            .map(|part| part.support(x, z, pad))
            .filter(|&top| top <= limit)
            .fold(self.floor_by(x, z, feet), max)
    }

    pub(crate) fn clear_at(&self, x: f64, z: f64, feet: f64, pad: f64) -> bool {
        self.opens(x, z, feet) && !self.field.blocked([x, feet + STEP, z], pad, BODY - STEP)
    }

    pub(crate) fn stairs(&self) -> impl Iterator<Item = ([f64; 3], [f64; 3], f64)> + '_ {
        self.field.stairs()
    }

    pub(crate) fn standing(&self, id: usize) -> bool {
        id < self.field.count() && self.field.stands(id)
    }
}

#[cfg(test)]
#[path = "layers_tests.rs"]
mod tests;
