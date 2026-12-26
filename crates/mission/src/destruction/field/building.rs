//! A building, or a parked car: many solids that come down together. It stands whole, then torn open, then as a ruin,
//! and never goes altogether: what is left still stops a round and a body. A piece says at which of the three it is
//! there, so the region that draws a building is also what decides its shape at each.
use super::{Field, Kind, SOUND};
use crate::json::Writer;
use crate::maths::{hypot, max, min};
use alloc::{sync::Arc, vec::Vec};

/// How far down a building is.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord)]
pub enum Stage {
    #[default]
    Whole,
    Torn,
    Fallen,
}
impl Stage {
    const fn bit(self) -> u8 {
        1 << self as u8
    }
}

/// What a building can take.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Make {
    pub strength: u8,
    /// A blow lighter than this does nothing to it.
    pub least: u8,
    /// Metal, as a car is. Any other is a wall to whatever meets it.
    pub metal: bool,
    /// It can be torn open and never brought down.
    pub stays: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Building {
    first: usize,
    /// At which stages each of its pieces stands, a bit for each.
    pieces: Arc<[u8]>,
    make: Make,
    left: u8,
    stage: Stage,
    /// When it was last struck, when it last came down a stage, and the way it was pushed then.
    struck: f64,
    at: f64,
    way: [f64; 2],
}

/// A building that has just come down a stage.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Fall {
    pub(crate) stage: Stage,
    /// The middle of its foot, and how high it stood.
    pub(crate) at: [f64; 3],
    pub(crate) high: f64,
    pub(crate) way: [f64; 2],
    pub(crate) metal: bool,
    building: usize,
}

/// A blow to all that stands near a point: how hard, all of it within `core` of the point and a third of it at `edge`,
/// and how long a building must have been left alone to feel it, for a heat that never lets up.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Blow {
    pub(crate) force: u8,
    pub(crate) core: f64,
    pub(crate) edge: f64,
    pub(crate) pause: f64,
}
impl Blow {
    pub(crate) const fn of(force: u8, core: f64, edge: f64) -> Self {
        Self { force, core, edge, pause: 0. }
    }
    fn felt(self, gap: f64) -> u8 {
        if gap > self.edge {
            return 0;
        }
        let out = max(0., gap - self.core) / max(1e-6, self.edge - self.core);
        libm::round(f64::from(self.force) * (1. - out * 2. / 3.)) as u8
    }
}

impl Field {
    /// Makes one building of the pieces registered from `first` on, each by the stages it stands at. They are pieces
    /// of no other, and at least one stands at every stage it can come to.
    pub fn build(&mut self, first: usize, pieces: &[u8], make: Make) -> bool {
        let end = first + pieces.len();
        let loose = self.buildings.last().is_none_or(|last| last.first + last.pieces.len() <= first);
        let stages: &[Stage] = if make.stays { &[Stage::Whole, Stage::Torn] } else { &STAGES };
        if pieces.is_empty()
            || end > self.parts.len()
            || !loose
            || make.strength == 0
            || self.parts[first..end].iter().any(|part| part.kind != Kind::Piece)
            || stages.iter().any(|stage| pieces.iter().all(|piece| piece & stage.bit() == 0))
        {
            return false;
        }
        let (left, pieces) = (make.strength, Arc::<[u8]>::from(pieces));
        for (part, &stands) in Arc::make_mut(&mut self.parts)[first..end].iter_mut().zip(pieces.iter()) {
            part.state.hp = if stands & Stage::Whole.bit() == 0 { 0 } else { SOUND.hp };
        }
        let still = (Stage::Whole, -1., -1., [0.; 2]);
        let (stage, struck, at, way) = still;
        self.buildings.push(Building { first, pieces, make, left, stage, struck, at, way });
        true
    }

    /// The building a piece is of.
    fn building_of(&self, part: usize) -> Option<&Building> {
        let past = self.buildings.partition_point(|building| building.first <= part);
        self.buildings[..past].last().filter(|building| part < building.first + building.pieces.len())
    }
    /// The active flights of the building supporting this foot. Static scenery has no building number, so
    /// its candidates still have to prove a connection to the same deck. Flight indices are in insertion order.
    pub(crate) fn stairs_for(&self, [x, y, z]: [f64; 3]) -> impl Iterator<Item = ([f64; 3], [f64; 3], f64, bool)> + '_ {
        let square = (super::square(x), super::square(z));
        let house = self.squares.get(&square).into_iter().flatten().find_map(|&id| {
            let part = self.parts[usize::from(id)];
            if part.kind != Kind::Piece
                || part.state.hp == 0
                || !part.over(x, z, 0.02)
                || (part.section(x, z)[1] - y).abs() > 0.24
            {
                return None;
            }
            self.building_of(usize::from(id))
        });
        let first = |key| self.flights.partition_point(|&id| usize::from(id) < key);
        let ids = house.map_or(self.flights.as_slice(), |house| {
            &self.flights[first(house.first)..first(house.first + house.pieces.len())]
        });
        ids.iter().filter_map(move |&id| {
            let part = self.parts[usize::from(id)];
            if part.state.hp == 0 {
                return None;
            }
            let (low, high, width) = part.ends();
            Some((low, high, width, house.is_some()))
        })
    }

    pub(super) fn metal(&self, part: usize) -> bool {
        self.building_of(part).is_some_and(|building| building.make.metal)
    }

    /// A blow at a point. Each building that came down a stage for it, in the order they were built.
    pub(crate) fn batter(&mut self, from: [f64; 3], blow: Blow, at: f64) -> Vec<Fall> {
        let mut falls = Vec::new();
        for id in 0..self.buildings.len() {
            let Building { first, ref pieces, make, left, stage, struck, .. } = self.buildings[id];
            let end = first + pieces.len();
            let last = if make.stays { Stage::Torn } else { Stage::Fallen };
            if stage == last || at - struck < blow.pause {
                continue;
            }
            // Its outer reach first: most are nowhere near.
            let standing = || self.parts[first..end].iter().filter(|part| part.state.hp > 0);
            let near = |part: &&super::Part| {
                hypot(&[part.centre[0] - from[0], part.centre[2] - from[2]]) <= part.reach() + blow.edge
            };
            let gap = standing().filter(near).map(|part| part.gap(from)).fold(f64::INFINITY, min);
            let felt = blow.felt(gap);
            if felt < make.least || felt == 0 {
                continue;
            }
            let left = left.saturating_sub(felt);
            let now = if left == 0 {
                last
            } else if left <= make.strength / 2 {
                Stage::Torn
            } else {
                Stage::Whole
            };
            let (foot, top) = standing().fold((f64::INFINITY, f64::NEG_INFINITY), |(foot, top), part| {
                (min(foot, part.base()), max(top, part.top()))
            });
            let [x, _, z] = self.parts[first].centre;
            let away = [x - from[0], z - from[2]];
            let way = away.map(|part| part / max(0.01, hypot(&away)));
            let building = &mut self.buildings[id];
            (building.left, building.struck) = (left, at);
            if now > stage {
                (building.stage, building.at, building.way) = (now, at, way);
                falls.push(Fall {
                    stage: now,
                    at: [x, foot, z],
                    high: top - foot,
                    way,
                    metal: make.metal,
                    building: id,
                });
                self.settle(id);
            }
        }
        falls
    }

    /// Puts each piece of a building up or down as its stage has it. The ways round what changed are worked out anew.
    fn settle(&mut self, id: usize) {
        let Building { first, ref pieces, stage, .. } = self.buildings[id];
        for (part, stands) in (first..).zip(pieces.iter()) {
            let hp = if stands & stage.bit() == 0 { 0 } else { SOUND.hp };
            if self.parts[part].state.hp != hp {
                Arc::make_mut(&mut self.parts)[part].state.hp = hp;
                self.broken.push(part as u16);
            }
        }
    }

    /// Whether a disc of radius `pad` about a point is over what a building stood on when it was whole.
    pub(crate) fn under(&self, fall: &Fall, x: f64, z: f64, pad: f64) -> bool {
        let Building { first, ref pieces, .. } = self.buildings[fall.building];
        let whole =
            self.parts[first..].iter().zip(pieces.iter()).filter(|(_, piece)| **piece & Stage::Whole.bit() != 0);
        whole.into_iter().any(|(part, _)| part.over(x, z, pad))
    }

    /// Every building struck so far, by its first piece.
    pub(super) fn write_buildings(&self, out: &mut Writer<'_>) {
        let mut struck = self.buildings.iter().filter(|building| building.left < building.make.strength).peekable();
        if struck.peek().is_none() {
            return;
        }
        out.open("buildings", "[");
        for building in struck {
            out.open("", "{");
            out.whole("id", u32::try_from(building.first).unwrap_or_default());
            out.whole("stage", building.stage as u32);
            out.whole("left", u32::from(building.left));
            out.number("at", building.at);
            out.number("dx", building.way[0]);
            out.number("dz", building.way[1]);
            out.close("}");
        }
        out.close("]");
    }
}
const STAGES: [Stage; 3] = [Stage::Whole, Stage::Torn, Stage::Fallen];

#[cfg(test)]
#[path = "building_tests.rs"]
mod tests;
