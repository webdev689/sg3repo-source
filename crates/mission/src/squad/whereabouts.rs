//! Where everyone on the mission is, for whatever else has to know.

use super::{MOST, apart};
use crate::parts::Player;
use crate::run::Run;

impl Run {
    /// Everyone on the mission, down or not: where they are and whether they stand. Whoever is not there is far off.
    pub(crate) fn soldiers(&self) -> [([f64; 2], bool); MOST + 1] {
        let mut all = [([f64::MAX; 2], false); MOST + 1];
        all[0] = ([self.player.x, self.player.z], !self.fallen() && !self.dead);
        if let Some(squad) = &self.squad {
            for (at, mate) in squad.mates.iter().enumerate() {
                all[at + 1] = (mate.at(), mate.up());
            }
        }
        all
    }

    /// Everyone on the mission but the player: where they are and whether they stand.
    pub(crate) fn squadmates(&self) -> impl Iterator<Item = ([f64; 2], bool)> {
        self.squad.iter().flat_map(|squad| &squad.mates).map(|mate| (mate.at(), mate.up()))
    }

    /// Whether a soldier on their feet is within `far` metres of a place.
    pub(crate) fn guarded(&self, x: f64, z: f64, far: f64) -> bool {
        self.soldiers().iter().any(|&(at, up)| up && apart(at, [x, z]) < far)
    }

    /// Count the actual party approaching a site, even while the site is still far off.
    /// A human or deployed squadmate can contribute. Remote seats and local garrisons cannot.
    pub(crate) fn local_strength(&self, x: f64, z: f64) -> usize {
        let [east, south] = self.nearest_soldier([x, z]);
        usize::from(self.standing_within(east, south, 42.))
    }

    /// How many of the squad on their feet are.
    pub(crate) fn standing_within(&self, x: f64, z: f64, far: f64) -> u8 {
        self.soldiers().iter().map(|&(at, up)| u8::from(up && apart(at, [x, z]) < far)).sum()
    }

    /// Whether nobody stands or lies within `far` metres of a place that `gap` measures to.
    pub(crate) fn vacant(&self, far: f64, gap: impl Fn(f64, f64) -> f64) -> bool {
        self.soldiers().iter().all(|&([x, z], _)| x == f64::MAX || gap(x, z) > far)
    }

    /// The nearest soldier on their feet to a place, or the player where none is.
    pub(crate) fn nearest_soldier(&self, from: [f64; 2]) -> [f64; 2] {
        let nearest = self.soldier_by(from);
        [nearest.x, nearest.z]
    }
    pub(crate) fn soldier_by(&self, from: [f64; 2]) -> &Player {
        let mates = self.squad.iter().flat_map(|squad| &squad.mates).filter(|mate| mate.up()).map(|mate| &mate.body);
        let me = (!self.fallen() && !self.dead).then_some(&self.player);
        let standing = me.into_iter().chain(mates).map(|body| (apart([body.x, body.z], from), body));
        // Of two as near, the first.
        let nearest = standing.min_by(|(one, _), (other, _)| one.total_cmp(other));
        nearest.map_or(&self.player, |(_, body)| body)
    }

    /// Keeps up the ways to the squad, one of them a tick, for whatever is after them and for each other.
    pub(crate) fn chart(&mut self) {
        let Some(land) = &mut self.land else { return };
        let me = (
            self.squad.as_ref().map_or(0, |squad| squad.me),
            [self.player.x, self.player.motion.height, self.player.z],
        );
        let mates = self
            .squad
            .iter()
            .flat_map(|squad| &squad.mates)
            .map(|mate| (mate.slot, [mate.body.x, mate.body.motion.height, mate.body.z]));
        // The first that is out of date, and no more.
        let _ = core::iter::once(me).chain(mates).any(|(pad, at)| land.chart(pad, at));
    }

    /// The next point of the way round to whoever of the squad an enemy is after, from near them, or from `up` on
    /// something there.
    pub(crate) fn way_by(&self, x: f64, z: f64, up: bool) -> Option<[f64; 2]> {
        let (land, pad) = (self.land.as_ref()?, self.prey_pad());
        if up { land.way_down(pad, [x, z]) } else { land.way_to(pad, [x, z]) }
    }

    /// How far a walk it is to them, metres. Infinitely far where there is no way.
    pub(crate) fn walk_by(&self, x: f64, z: f64) -> f64 {
        self.land.as_ref().map_or(f64::INFINITY, |land| land.walk_to(self.prey_pad(), [x, z]))
    }

    pub(crate) fn prey_pad(&self) -> u32 {
        self.squad.as_deref().map_or(0, |squad| self.double().map_or(squad.me, |at| squad.mates[at].slot))
    }
}
