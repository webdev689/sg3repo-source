//! The gravity well a chain of kills opens with Red Planet, and a Vortex where it bursts: it draws in what it reaches,
//! holds its blows back and wears it down. A Bulwark stands its ground and only takes the harm.

use super::navigation;
use crate::faction::RADIUS;
use crate::json::Writer;
use crate::maths::{hypot, min};
use crate::parts::Status;
use crate::run::Run;
use crate::tables::Kind;

/// Seconds it lasts, seconds between its bites and what one takes in the armory's points.
const LASTS: f64 = 2.;
const EVERY: f64 = 0.2;
const BITE: f64 = 12.;
/// How far it reaches, as far as a frag's blast does, and how near and how fast it draws a body in.
const REACH: f64 = 4.8;
const NEAR: f64 = 0.7;
const PULL: f64 = 2.4;
/// Seconds a bite holds a blow back, and that a body rocks from any blow (`Enemy::stagger`).
const HOLDS: f64 = 0.24;
const ROCKS: f64 = 0.48;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Well {
    x: f64,
    z: f64,
    born: f64,
    next: f64,
    reach: f64,
    /// Opened by a Vortex, whose look is its own.
    vortex: bool,
}

impl Well {
    pub(crate) fn write(self, out: &mut Writer<'_>) {
        out.open("well", "{");
        for (key, value) in [("x", self.x), ("z", self.z), ("born", self.born)] {
            out.number(key, value);
        }
        if self.vortex {
            out.flag("vortex", true);
        }
        out.unseen(|out| out.number("next", self.next));
        out.number("radius", self.reach);
        out.number("until", self.born + LASTS);
        out.close("}");
    }
}

impl Run {
    pub(crate) fn open_well(&mut self, x: f64, z: f64) {
        self.well = Some(Well { x, z, born: self.t, next: self.t + EVERY, reach: REACH, vortex: false });
        self.panned("rupture", self.pan(x, z));
    }

    /// The same, opened by a Vortex that reaches `reach` metres.
    pub(crate) fn open_vortex(&mut self, x: f64, z: f64, reach: f64) {
        self.open_well(x, z);
        self.well = self.well.map(|well| Well { reach, vortex: true, ..well });
    }

    pub(crate) fn tend_well(&mut self, dt: f64) {
        let Some(mut well) = self.well else { return };
        let bites = self.t + 1e-6 >= well.next;
        if bites {
            well.next += EVERY;
        }
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            let gap = hypot(&[well.x - foe.x, well.z - foe.z]);
            if foe.phased() || foe.hp <= 0. || foe.t < 0. || gap >= well.reach {
                continue;
            }
            if foe.kind != Kind::Bulwark {
                self.draw_in(index, well, gap, dt);
            }
            if bites {
                self.well_bite(index);
            }
        }
        self.well = (self.t + 1e-6 < well.born + LASTS).then_some(well);
    }

    fn draw_in(&mut self, index: usize, well: Well, gap: f64, dt: f64) {
        let foe = &self.host[index];
        if gap <= NEAR || foe.lift - self.footing(foe.x, foe.z) > 0.1 {
            return;
        }
        let step = min(PULL * dt, gap - NEAR) / gap;
        let (x, z) = (foe.x + (well.x - foe.x) * step, foe.z + (well.z - foe.z) * step);
        // The brood's vault is a room of its own, with nothing but cover in it.
        let walled = (!self.outside() || self.land.is_some()) && foe.brood_id.is_none();
        let free = if walled { navigation::free(self, x, z) } else { !self.apron_blocked(x, z, RADIUS) };
        if free && self.cover_at(x, z) == 0. {
            let lift = self.footing(x, z);
            let foe = &mut self.host[index];
            (foe.x, foe.z, foe.lift) = (x, z, lift);
        }
    }

    fn well_bite(&mut self, index: usize) {
        let now = self.t;
        let foe = &mut self.host[index];
        let damage = crate::outgoing::mission_damage(foe, BITE);
        let at = [foe.x, foe.lift + foe.size() * 0.6, foe.z];
        if foe.kind == Kind::Bulwark {
            // Its shoulders first, and its chest once both have opened it.
            let open = foe.mask & 3 == 3;
            let Some(organ) = (0..3).find(|&organ| foe.parts[organ] > 0. && (organ < 2 || open)) else { return };
            self.wound(index, organ, damage, at);
        } else {
            if foe.stagger.is_none_or(|last| now - last >= ROCKS - HOLDS) {
                foe.stagger = Some(now - (ROCKS - HOLDS));
            }
            foe.interrupt();
            if foe.kind == Kind::Soldier {
                return self.soldier_damage(index, damage, 2, &["cross", "back"], at, true);
            }
            self.lattice_hit(index, damage, at);
        }
        if self.host[index].hp <= 0. {
            self.kill(index);
        }
    }

    pub(crate) fn write_well(&self, out: &mut Writer<'_>) {
        if let Some(well) = self.well {
            well.write(out);
        }
    }
}

impl crate::parts::Enemy {
    /// Its blow or its shot, broken off.
    pub(crate) fn interrupt(&mut self) {
        if self.status != Status::Attack {
            return;
        }
        if let Some(mut rifle) = self.rifle {
            rifle.lower(self, 0.);
            self.rifle = Some(rifle);
        } else {
            self.status = Status::Idle;
            self.age = 0.;
            self.wind = false;
            self.dealt = false;
        }
    }
}
