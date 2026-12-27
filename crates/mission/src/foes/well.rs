//! The gravity well a chain of kills opens with Red Planet: it draws in what it reaches on its own floor, holds its
//! blows back and wears it down. A Bulwark stands its ground and only takes the harm.

use super::navigation;
use crate::faction::RADIUS;
use crate::json::Writer;
use crate::land::{BODY, STEP};
use crate::maths::{hypot, min};
use crate::parts::{Enemy, Status};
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
    /// How high the floor is there that whoever fell belonged to.
    y: f64,
    z: f64,
    born: f64,
    next: f64,
}

impl Well {
    pub(crate) fn write(self, out: &mut Writer<'_>) {
        out.open("well", "{");
        for (key, value) in [("x", self.x), ("y", self.y), ("z", self.z), ("born", self.born)] {
            out.number(key, value);
        }
        out.unseen(|out| out.number("next", self.next));
        out.number("radius", REACH);
        out.number("until", self.born + LASTS);
        out.close("}");
    }

    /// Whether a body belongs to the well's own floor, whatever it is up on there.
    fn shares(self, run: &Run, foe: &Enemy) -> bool {
        let Some(land) = run.land.as_deref() else { return true };
        let upstairs = self.y > land.height(self.x, self.z) + STEP;
        let floor = if upstairs { self.y } else { land.height(foe.x, foe.z) };
        (land.storey([foe.x, foe.lift, foe.z]) - floor).abs() < BODY
    }
}

impl Run {
    /// Opens one where a body fell with its feet at `feet`.
    pub(crate) fn open_well(&mut self, x: f64, feet: f64, z: f64) {
        let y = self.land.as_ref().map_or(feet, |land| land.storey([x, feet, z]));
        self.well = Some(Well { x, y, z, born: self.t, next: self.t + EVERY });
        self.panned("rupture", self.pan(x, z));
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
            if foe.phased() || foe.hp <= 0. || foe.t < 0. || gap >= REACH || !well.shares(self, foe) {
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
        if gap <= NEAR {
            return;
        }
        let step = min(PULL * dt, gap - NEAR) / gap;
        let (x, z) = (foe.x + (well.x - foe.x) * step, foe.z + (well.z - foe.z) * step);
        let lift = if self.perched(foe) {
            self.slides(foe, x, z)
        } else {
            // The brood's vault is a room of its own, with nothing but cover in it.
            let walled = (!self.outside() || self.land.is_some()) && foe.brood_id.is_none();
            let free = if walled { navigation::free(self, x, z) } else { !self.apron_blocked(x, z, RADIUS) };
            (free && self.cover_at(x, z) == 0.).then(|| self.footing(x, z))
        };
        if let Some(lift) = lift {
            let foe = &mut self.host[index];
            (foe.x, foe.z, foe.lift) = (x, z, lift);
        }
    }

    /// How high one on an upper floor stands a step from there, where that floor goes on. One up on something keeps
    /// its place.
    fn slides(&self, foe: &Enemy, x: f64, z: f64) -> Option<f64> {
        let land = self.land.as_deref()?;
        let floor = land.floor_at(x, z, foe.lift, navigation::RADIUS);
        let level = land.storey([foe.x, foe.lift, foe.z]) == foe.lift && (floor - foe.lift).abs() <= STEP;
        (level && land.clear_at(x, z, floor, navigation::RADIUS)).then_some(floor)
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

#[cfg(test)]
mod tests {
    use crate::land::vertical::tests::tower;
    use crate::stage::Stage;
    use crate::tables::Kind;
    use crate::tick::DT;
    use crate::{Options, Profile, Run};

    #[test]
    fn a_well_works_on_the_floor_it_opens_on_and_on_no_other() {
        for opened in [3.2, 0.] {
            let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
            run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
            run.stand_on(tower(0.));
            for lift in [3.2, 0.] {
                let foe = run.spawn(Kind::Husk, 2.6, 2., 0.);
                (run.host[foe].lift, run.host[foe].hp) = (lift, 1e6);
            }
            run.open_well(2.6, opened, -1.5);
            for _ in 0..90 {
                run.t += DT;
                run.tend_well(DT);
            }
            for foe in &run.host {
                let (drawn, hurt) = (2. - foe.z, foe.hp < 1e6);
                let right = if foe.lift == opened { drawn > 2. && hurt } else { drawn == 0. && !hurt };
                assert!(right, "from {opened}: at {} it is drawn {drawn:.2} m, hurt {hurt}", foe.lift);
            }
        }
    }
}
