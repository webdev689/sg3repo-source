//! The decks of a mission's road bridges. Each is a solid of the field over ground of its own, so one point of the land
//! can have two floors. A creature or a soldier of the armies only ever keeps to the deck. A pilot, a vehicle, a round
//! and a look can pass under it too, and which floor is theirs goes by how high they are.

use super::way::Patch;
use super::{BENEATH, CLOSED, GRADE, Land, SCRAMBLE, STEP, WADE, WATER};
use crate::destruction::field::Part;
use crate::maths::{hypot, max};

/// A deck is over the land by this sample.
const DECK: u8 = 4;
/// How far apart a walk on or off a deck is looked at, metres.
const PACE: f64 = 0.25;

// Marked functions are called in so many places that a copy in each would outgrow the WebAssembly modules' budgets.
impl Land {
    /// Marks the samples by every deck, so that nowhere else is ever searched for one.
    pub(super) fn mark_decks(&mut self) {
        let mut flags = self.flags.to_vec();
        for [x, z, reach] in self.field.decks() {
            // Far enough past a deck that a step of one sample onto it starts or ends by a mark.
            for at in Patch::about(self, [x, z, reach + 2. * self.step]).samples(self) {
                flags[at] |= DECK;
            }
        }
        self.flags = flags.into();
    }

    /// How high the deck over a point is, where there is one that a body whose soles are at `feet` is not under.
    /// Whoever's height is not asked about is on the ground beneath an overpass.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn deck(&self, x: f64, z: f64, feet: f64) -> Option<f64> {
        if !self.flagged(x, z, DECK) {
            return None;
        }
        let carries = |part: &Part| part.deck() && (feet < f64::INFINITY || !part.overpass());
        let top = self.field.around(x, z, 0.).filter(carries).map(Part::top).reduce(max);
        top.filter(|&top| top <= feet + STEP)
    }

    /// How high whoever walks here stands, before any crater: on the deck of a bridge, or on the ground.
    #[must_use]
    pub fn height(&self, x: f64, z: f64) -> f64 {
        self.floor_by(x, z, f64::INFINITY)
    }

    /// The same for a body whose soles are at `feet`, which may be under the deck.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn floor_by(&self, x: f64, z: f64, feet: f64) -> f64 {
        let bed = self.bed(x, z);
        self.deck(x, z, feet).map_or(bed, |top| max(top, bed))
    }

    /// Whether whoever walks can stand here: on the map, and on a deck or on ground neither too steep nor too deep.
    #[must_use]
    pub fn open(&self, x: f64, z: f64) -> bool {
        self.opens(x, z, f64::INFINITY)
    }

    /// The same for a body whose soles are at `feet`.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn opens(&self, x: f64, z: f64, feet: f64) -> bool {
        let [west, north, east, south] = self.corners();
        (west..=east).contains(&x)
            && (north..=south).contains(&z)
            && (!self.flagged(x, z, CLOSED) || self.deck(x, z, feet).is_some())
    }

    /// A low floor by itself says nothing about water. A shore may cut across a
    /// triangle whose nearest sample is dry, so check all three of its vertices.
    fn flooded(&self, x: f64, z: f64) -> bool {
        let ([column, row], [east, south]) = self.square(x, z);
        let nw = row * self.across + column;
        let third = if east + south <= 1. { nw } else { nw + self.across + 1 };
        let flags = self.flags[nw + 1] | self.flags[nw + self.across] | self.flags[third];
        flags & WATER != 0 && self.bed(x, z) < WADE
    }

    /// A hull can straddle several survey samples. At each contact, a closed sample
    /// can stand for a cliff on the *other* triangle or a shore already out of water.
    /// Keep hard closures, including authored indoor edges, independent of terrain.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn drivable(&self, x: f64, z: f64, ceiling: f64) -> bool {
        let [west, north, east, south] = self.corners();
        if !(west..=east).contains(&x) || !(north..=south).contains(&z) {
            return false;
        }
        let flags = self.flags[self.nearest(x, z)];
        if flags & CLOSED != 0 && flags & (GRADE | WATER) == 0 || self.flooded(x, z) {
            return self.deck(x, z, ceiling).is_some_and(|top| top >= WADE);
        }
        if flags & GRADE == 0 {
            return true;
        }
        hypot(&self.slope(x, z)) <= SCRAMBLE || self.deck(x, z, ceiling).is_some()
    }

    /// Whether going from one point to another is over the side of the deck a body at `feet` is on, to more than `drop`
    /// below. Under most decks is the bed of a gorge or a strip of bank that nobody could climb out of.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn ledge(&self, [x, z]: [f64; 2], [tx, tz]: [f64; 2], feet: f64, drop: f64) -> bool {
        self.deck(x, z, feet).is_some() && self.floor_by(x, z, feet) - self.floor_by(tx, tz, feet) > drop
    }

    /// A player may drop from a bridge onto lower ground. Keep the guard where the drop
    /// is too high to climb back from and the bank is cut off from the entire mission.
    /// Check neighbours because the nearest survey point may still be on the deck.
    pub(super) fn bank_below(&self, from: [f64; 2], to: [f64; 2], feet: f64) -> bool {
        if !self.ledge(from, to, feet, 3.) || !self.charted() || self.flagged(to[0], to[1], BENEATH) {
            return true;
        }
        // A landing or catwalk alongside the deck can span a gorge. Judge the drop
        // to that surface before looking for a way out along the bed below it.
        if self.floor_by(from[0], from[1], feet) - self.floor_at(to[0], to[1], feet, 0.) <= 3. {
            return true;
        }
        let at = self.nearest(to[0], to[1]);
        let connected = |id| self.way.open(id) && self.joins(to, self.place(id));
        connected(at) || super::way::STEPS.iter().any(|&(dx, dz, _)| self.step_from(at, dx, dz).is_some_and(connected))
    }

    /// Whether whoever walks can go from one point to another as decks have it: on or off one where it meets the road,
    /// and never up or down its side. The two are no further apart than two samples.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn joins(&self, [x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> bool {
        if !self.flagged(x, z, DECK) && !self.flagged(tx, tz, DECK) {
            return true;
        }
        let paces = max(1., libm::ceil(hypot(&[tx - x, tz - z]) / PACE));
        let stand = |t: f64| {
            let (x, z) = (x + (tx - x) * t, z + (tz - z) * t);
            (self.deck(x, z, f64::INFINITY).is_some(), self.height(x, z))
        };
        let (mut at, mut last) = (1., stand(0.));
        while at <= paces {
            let next = stand(at / paces);
            if next.0 != last.0 && (next.1 - last.1).abs() > STEP {
                return false;
            }
            (at, last) = (at + 1., next);
        }
        true
    }
}

#[cfg(test)]
#[path = "decks_tests.rs"]
pub(crate) mod tests;
