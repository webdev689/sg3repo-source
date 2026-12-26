//! What each weapon does to a building, and what a building coming down does to whoever is beside it.
//!
//! The weapons are ranked as Helldivers 2 ranks them by demolition force: a rifle marks a wall, a grenade wrecks a
//! parked car, a launcher or a cannon opens a home, and the great strikes bring down whole blocks.
use super::field::building::{Blow, Fall, Stage};
use crate::casualty::Blast;
use crate::maths::{max, unit};
use crate::ordnance::blast::girth;
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::Kind;

/// A round of an autocannon, from a jet or a vehicle.
pub(crate) const ROUND: Blow = Blow::of(2, 0.4, 0.4);
/// A vehicle at speed.
pub(crate) const RAM: Blow = Blow::of(6, 0.5, 0.5);
pub(crate) const FRAG: Blow = Blow::of(6, 1.5, 3.6);
/// A tank's shell.
pub(crate) const CANNON: Blow = Blow::of(10, 1.5, 3.);
pub(crate) const KINETIC: Blow = Blow::of(40, 4., 8.);

/// What falling masonry does to a player, of their hundred, to a creature, and to a hull: as a building comes down,
/// and as it is only torn open.
const DOWN: Falling = Falling { pad: 2.6, hurt: 45., harm: 12., hull: 160., shake: [0.7, 60.] };
const OPEN: Falling = Falling { pad: 1.6, hurt: 18., harm: 5., hull: 50., shake: [0.35, 40.] };
struct Falling {
    /// How far out from its walls it comes down on them, metres.
    pad: f64,
    hurt: f64,
    harm: f64,
    hull: f64,
    /// How hard the view shakes beside it, and how far off that is still felt.
    shake: [f64; 2],
}

impl Run {
    /// A blow at a point to every building near it.
    pub(crate) fn pummel(&mut self, from: [f64; 3], blow: Blow) {
        let Some(land) = &mut self.land else { return };
        let before = land.field.broken();
        let falls = land.field.batter(from, blow, self.t);
        land.reopen(before);
        for fall in falls {
            self.comes_down(&fall);
        }
    }

    fn comes_down(&mut self, fall: &Fall) {
        let [x, _, z] = fall.at;
        let way = [fall.way[0], 0., fall.way[1]];
        if fall.metal {
            return self.happened("wrecked", fall.at, way, "metal", fall.high);
        }
        let (what, falling) = if fall.stage == Stage::Fallen { ("collapse", DOWN) } else { ("torn", OPEN) };
        self.happened(what, fall.at, way, "wall", fall.high);
        self.loud(fall.at);
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            let there = foe.t >= 0. && !foe.phased() && foe.ordeal.gone.is_none() && foe.hp > 0.;
            if !there
                || foe.kind == Kind::Bulwark
                || !self.falls_near(fall, [foe.x, foe.lift + foe.ordeal.up(), foe.z], falling.pad + girth(foe.kind))
            {
                continue;
            }
            if foe.kind == Kind::Soldier {
                self.splash_soldier(index, 0., falling.harm, Blast::Strike);
            } else {
                self.pound(index, falling.harm);
            }
        }
        let under = |car: &&crate::vehicle::Vehicle| {
            car.alive() && self.falls_near(fall, [car.x, car.y, car.z], falling.pad + car.frame.size()[0] / 2.)
        };
        let hulls: alloc::vec::Vec<_> =
            self.vehicles.iter().filter(under).map(|car| (car.id, [car.x, car.y + 1.4, car.z])).collect();
        for (id, at) in hulls {
            self.hit_hull(id, falling.hull, at, true);
        }
        let felt = |run: &mut Self| {
            let [hard, far] = falling.shake;
            run.shake = max(run.shake, hard * (1. - unit(run.near(x, z) / far)));
            if run.falls_near(fall, [run.player.x, run.player.motion.height, run.player.z], falling.pad) {
                run.harm(Cause::Blast, x, z, falling.hurt);
            }
        };
        felt(self);
        self.others_too(felt);
    }

    /// Debris catches those on the roof, but not the occupants of a much higher floor next door.
    fn falls_near(&self, fall: &Fall, [x, feet, z]: [f64; 3], pad: f64) -> bool {
        feet < fall.at[1] + fall.high + 4. && self.land.as_ref().is_some_and(|land| land.field.under(fall, x, z, pad))
    }
}

#[cfg(test)]
#[path = "collapse_tests.rs"]
mod tests;
