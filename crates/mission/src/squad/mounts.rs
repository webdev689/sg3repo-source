//! The squad among vehicles: who of them is on foot, who is at which gun, and out of a hull's way.

use super::Mate;
use crate::parts::Player;
use crate::run::Run;
use crate::vehicle::Vehicle;
use alloc::vec::Vec;

/// How near a hull whoever is on foot is moved aside, metres.
pub(super) const ASIDE: f64 = 0.37;

impl Mate {
    /// Whether they are in no vehicle.
    fn walks(&self) -> bool {
        self.seat.is_none() && self.own.as_ref().is_none_or(|own| own.gunner.is_none())
    }
}

impl Run {
    /// Everyone of the squad on their feet and at no vehicle's gun: their pad and their eye.
    pub(crate) fn afoot(&self) -> Vec<(u32, [f64; 3])> {
        let eye = |body: &Player| [body.x, body.y, body.z];
        let me = (!self.fallen() && !self.dead && self.gunner.is_none())
            .then(|| (self.squad.as_ref().map_or(0, |squad| squad.me), eye(&self.player)));
        let mates = self.squad.iter().flat_map(|squad| &squad.mates).filter(|mate| mate.up() && mate.walks());
        me.into_iter().chain(mates.map(|mate| (mate.slot, eye(&mate.body)))).collect()
    }

    /// Whether a hull is in the way of a squadmate with their `feet` that high at a place.
    pub(super) fn hulled(&self, [x, z]: [f64; 2], feet: f64) -> bool {
        // A little wider than `push_squad`, so that nobody walks to where they would be moved aside.
        self.vehicles.iter().any(|car| car.covers(x, z, ASIDE + 0.01) && car.meets([x, z], feet))
    }

    /// Whoever of the squad a hull is on goes where `aside` has them, down or not. The pads of those who were on their
    /// feet.
    pub(crate) fn push_squad(&mut self, car: &Vehicle, aside: impl Fn(f64, f64) -> Option<[f64; 2]>) -> Vec<u32> {
        let mut pushed = Vec::new();
        let up = !self.fallen();
        let me = self.squad.as_ref().map_or(0, |squad| squad.me);
        let mine = self.gunner.is_none().then_some((me, up, &mut self.player));
        let mates = self.squad.iter_mut().flat_map(|squad| &mut squad.mates);
        let mates = mates.filter(|mate| mate.walks());
        for (slot, up, body) in mine.into_iter().chain(mates.map(|mate| (mate.slot, mate.up(), &mut mate.body))) {
            if car.covers(body.x, body.z, ASIDE)
                && car.meets([body.x, body.z], body.motion.height)
                && let Some([x, z]) = aside(body.x, body.z)
            {
                (body.x, body.z) = (x, z);
                if up {
                    pushed.push(slot);
                }
            }
        }
        pushed
    }

    /// The pad of whoever of the squad has a vehicle's gun.
    pub(crate) fn gunners_pad(&self, car: u32) -> Option<u32> {
        let squad = self.squad.as_ref();
        if self.gunner.is_some_and(|gunner| gunner.car == car) {
            return Some(squad.map_or(0, |squad| squad.me));
        }
        let has =
            |mate: &&Mate| mate.own.as_ref().is_some_and(|own| own.gunner.is_some_and(|gunner| gunner.car == car));
        squad?.mates.iter().find(has).map(|mate| mate.slot)
    }
}
