//! One independent scavenger can already be at a cache when the squad lands. A stolen weapon
//! determines the report and ballistics only. The bearer has no section, calls or army tickets.
use super::{MUZZLE, Rifle, WALK_PACE};
use crate::conquest::Conquest;
use crate::maths::{Random, hypot, max, min};
use crate::operation::Operation;
use crate::parts::{Enemy, Status};
use crate::rank::{Class, Rank};
use crate::run::Run;
use crate::tables::Kind;

impl Enemy {
    pub(crate) fn independent(&self) -> bool {
        self.rifle.as_ref().is_some_and(|gun| gun.shelter.is_some())
    }
}

impl Run {
    pub(crate) fn place_straggler(&mut self, order: &Operation) {
        let level = match order {
            Operation::Hold(field) => field.level,
            Operation::Sortie(field) => field.level,
            Operation::Expedition(field) => field.level,
            Operation::Conquest(field) if field.order().is_some() => field.level,
            Operation::Conquest(_) => return,
        };
        let mut roll = Random { state: self.scatter.state ^ 0x572c_e91b };
        roll.draw();
        if roll.draw() >= [0., 0.30, 0.38, 0.45, 0.50][level] {
            return;
        }
        let Some(land) = self.land.as_deref() else { return };
        let sites = order.finds().outlying(self);
        if sites.is_empty() {
            return;
        }
        let offset = (roll.draw() * sites.len() as f64) as usize;
        for at in sites.iter().cycle().skip(offset).take(sites.len().min(8)) {
            let Some([x, z]) = land.beside(&mut roll, *at, 3., 8.) else { continue };
            let y = self.floor(x, z);
            let exit = order.exit();
            if self.near(x, z) < 35.
                || hypot(&[exit.x - x, exit.z - z]) < 15.
                || !Conquest::off_hulls(self, [x, z])
                || !self.rifle_sight([x, y + 1., z], [at[0], self.floor(at[0], at[1]) + 0.6, at[1]])
            {
                continue;
            }
            let index = self.enlist(Class::Light, Rank::Minor, x, z, 0.);
            let foe = &mut self.host[index];
            foe.status = Status::Idle;
            foe.cool = 1.5;
            if let Some(gun) = &mut foe.rifle {
                gun.shelter = Some([x, y, z]);
                gun.facing = libm::atan2(at[0] - x, z - at[1]);
            }
            return;
        }
    }

    /// A short bound at a visible target or a return to shelter. Never use the intro's fenced yard.
    pub(super) fn scavenge(&self, foe: &mut Enemy, gun: &mut Rifle, home: [f64; 3], dt: f64) {
        let Some(land) = self.land.as_deref() else { return };
        let from = [foe.x, foe.lift, foe.z];
        let gap = hypot(&[home[0] - foe.x, home[2] - foe.z]);
        let goal = if gun.trail.is_some_and(|trail| trail[2] > self.t) && gap < 10. {
            let [dx, dz] = gun.course;
            let scale = 3. / max(hypot(&[dx, dz]), 1.);
            let (x, z) = (foe.x + dx * scale, foe.z + dz * scale);
            if hypot(&[x - home[0], z - home[2]]) < 12. && land.free(x, z, 0.4) {
                [x, self.floor(x, z), z]
            } else {
                home
            }
        } else {
            home
        };
        if hypot(&[goal[0] - foe.x, goal[2] - foe.z]) < 0.7 {
            foe.status = Status::Idle;
            return;
        }
        let speed = if foe.fallout.limping() { 1.47 } else { WALK_PACE };
        let Some([x, y, z]) = foe.course.guide.patrol(land, from, goal, 0.38, speed * dt, self.t) else {
            foe.status = Status::Idle;
            return;
        };
        let step = hypot(&[x - foe.x, z - foe.z]);
        if step < 0.0001 || !Conquest::off_hulls(self, [x, z]) {
            foe.status = Status::Idle;
            return;
        }
        gun.heading = libm::atan2(x - foe.x, foe.z - z);
        if gun.trail.is_none() {
            gun.facing = gun.heading;
        }
        gun.step += step;
        [foe.x, foe.lift, foe.z] = [x, y, z];
        foe.status = Status::Walk;
    }

    /// Fire back at nearby creatures or soldiers in an open lane. No through-wall
    /// assistance from a distant scavenger and no loot credit for these shots.
    pub(super) fn defend_cache(&mut self, foe: &mut Enemy, gun: &mut Rifle) -> bool {
        if gun.think > 0.
            || foe.cool > 0.
            || gun.reloading
            || gun.suppressed > 0.
            || foe.status == Status::Attack
            || self.near(foe.x, foe.z) > 55.
        {
            return false;
        }
        let from = [foe.x, self.soles(foe) + MUZZLE, foe.z];
        let mut best = min(self.near(foe.x, foe.z), 16.);
        let mut target = None;
        for (index, hostile) in self.host.iter().enumerate() {
            if hostile.id == foe.id
                || hostile.hp <= 0.
                || hostile.t < 0.
                || hostile.phased()
                || !matches!(hostile.kind, Kind::Husk | Kind::Skitter | Kind::Soldier)
            {
                continue;
            }
            let to =
                [hostile.x, self.soles(hostile) + if hostile.kind == Kind::Skitter { 0.42 } else { 1. }, hostile.z];
            let ray = super::delta(from, to);
            let dist = hypot(&ray);
            if dist < best
                && self.rifle_sight(from, to)
                && Conquest::sight_past(self, from, to, None)
                && !self.host.iter().any(|peer| {
                    peer.id != foe.id
                        && peer.id != hostile.id
                        && peer.hp > 0.
                        && peer.t >= 0.
                        && self.blocks_round(peer, from, ray, 1.)
                })
            {
                best = dist;
                target = Some((index, hostile.id, hostile.kind, to));
            }
        }
        let Some((index, id, kind, to)) = target else { return false };
        gun.facing = libm::atan2(to[0] - foe.x, foe.z - to[2]);
        gun.fired = Some(self.t);
        gun.tracer = to;
        gun.launch = from;
        gun.spend(foe, 0.5);
        // Clear the partial burst so turning on the player always includes a fresh warning.
        gun.burst = 0;
        gun.think = 0.45;
        self.sound_at(gun.report(), foe.x, foe.z);
        let damage = crate::conquest::round(gun.class);
        if kind == Kind::Soldier {
            self.struck_by_army(id, damage, &["back", "chest"], to)
        } else {
            self.faction_hit(index, damage)
        }
        true
    }
}

#[cfg(test)]
#[path = "straggler_tests.rs"]
mod tests;
