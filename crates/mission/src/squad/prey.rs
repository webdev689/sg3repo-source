//! Whom of the squad an enemy goes for.

use super::{Mate, Soldier, apart};
use crate::foes::navigation::Field;
use crate::operation::Operation;
use crate::parts::{Enemy, Player, Status};
use crate::run::Run;
use crate::tables::Kind;

/// How much nearer another soldier must be before an enemy leaves the one it is after.
const KEEPS: f64 = 0.7;

impl Run {
    pub(crate) fn assault_body(&self, at: [f64; 2]) -> Option<(u32, Player)> {
        self.afoot()
            .into_iter()
            .find(|(_, eye)| apart(at, [eye[0], eye[2]]) < 0.15)
            .and_then(|(slot, _)| Some((slot, self.assault_victim(slot)?)))
    }

    pub(crate) fn assault_victim(&self, slot: u32) -> Option<Player> {
        if let Some(squad) = &self.squad {
            if slot != squad.me {
                let mate = squad.mate(slot)?;
                return (mate.up() && mate.fresh <= self.t).then_some(mate.body);
            }
            if squad.fresh > self.t || squad.down.is_some() {
                return None;
            }
        }
        (!self.dead && self.player.hp > 0.).then_some(self.player)
    }

    /// Inspect each standing body in its own slot, before one of them stands in for the player.
    pub(crate) fn band_candidates(&self, prey: u32) -> impl Iterator<Item = (u32, &Player, &Soldier, f64)> {
        let squad = self.squad.as_deref();
        let me = (!self.dead && !self.fallen() && squad.is_none_or(|squad| squad.fresh <= self.t))
            .then(|| (squad.map_or(0, |squad| squad.me), &self.player, &self.soldier));
        let mates = squad
            .into_iter()
            .flat_map(|squad| &squad.mates)
            .filter(|mate| mate.up() && mate.fresh <= self.t)
            .map(|mate| (mate.slot, &mate.body, &mate.soldier));
        me.into_iter()
            .chain(mates)
            .map(move |(slot, body, soldier)| (slot, body, soldier, if slot == prey { KEEPS } else { 1. }))
    }

    /// Where whoever an enemy is after is.
    pub(crate) fn prey_at(&self, foe: &Enemy) -> [f64; 2] {
        let mate = self.squad.as_ref().and_then(|squad| squad.mate(foe.prey));
        mate.map_or([self.player.x, self.player.z], Mate::at)
    }

    /// Moves an enemy with whoever it is after in the player's place. A creature goes for the hull around somebody in
    /// a vehicle; a soldier shoots at them where they sit.
    pub(crate) fn go_for(&mut self, index: usize, foe: &mut Enemy, dt: f64, field: &mut Option<Field>) {
        self.stand_in(foe.prey);
        let seat = [self.player.x, self.player.z, self.player.motion.height];
        let hull = if foe.kind == Kind::Soldier { None } else { self.at_hull(foe.x, foe.z) };
        if let Some([x, y, z]) = hull {
            (self.player.x, self.player.z, self.player.motion.height) = (x, z, y);
        }
        self.move_enemy(index, foe, dt, field);
        if hull.is_some() {
            [self.player.x, self.player.z, self.player.motion.height] = seat;
        }
        self.stand_back();
    }

    /// Which soldier an enemy goes for: the one it was after, unless another is a good deal nearer. It never turns in
    /// the middle of a strike, and lets the fallen lie.
    pub(crate) fn choose_prey(&self, foe: &mut Enemy) {
        let Some(squad) = &self.squad else { return };
        if foe.hp <= 0. || foe.committed() {
            return;
        }
        // A bite or swipe already showed its warning to one soldier. If they fell, spend the
        // recovery before choosing a new strike. A failed stand-in would otherwise hit the leader.
        if foe.intent.cast.is_some() && foe.status == Status::Attack {
            if self.assault_victim(foe.prey).is_some() {
                return;
            }
            foe.intent.cast = None;
            foe.claw_hull = None;
            foe.status = Status::Idle;
            foe.cool = crate::foes::steps::rest(foe.kind == Kind::Skitter);
            foe.age = 0.;
            foe.dealt = false;
        }
        let me = (squad.me, &self.player, squad.down.is_none(), squad.fresh);
        let mates = squad.mates.iter().map(|mate| (mate.slot, &mate.body, mate.up(), mate.fresh));
        let standing = core::iter::once(me).chain(mates).filter(|&(_, _, up, _)| up);
        let busy = foe.status == Status::Attack || foe.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy);
        let watching = match self.operation.as_deref() {
            Some(Operation::Sortie(sortie)) if sortie.hunting(foe) => Some(sortie),
            _ => None,
        };
        let mut best = (f64::INFINITY, squad.me);
        let soles = self.soles(foe);
        for (slot, body, _, fresh) in standing {
            if busy && slot == foe.prey {
                return;
            }
            // One detected soldier cannot reveal a closer squadmate behind cover.
            if watching.is_some_and(|sortie| !sortie.remembers(foe, slot)) {
                // If the last witness fell, stand in a living body for the search. The band
                // does not recognize this slot and cannot chase it on somebody else's report.
                if !best.0.is_finite() {
                    best.1 = slot;
                }
                continue;
            }
            let at = [body.x, body.z];
            let dy = body.motion.height - soles;
            let far = crate::maths::hypot(&[apart(at, [foe.x, foe.z]), dy]) * if slot == foe.prey { KEEPS } else { 1. };
            // Somebody just revived is the last anyone goes for.
            let preferred =
                foe.spoor.is_some_and(|trail| trail.follows(slot)) || (foe.intent.rallied > self.t && slot == foe.prey);
            let far = if fresh > self.t {
                far + 1000.
            } else if preferred {
                0.
            } else {
                far
            };
            if far < best.0 {
                best = (far, slot);
            }
        }
        foe.prey = best.1;
    }
}
