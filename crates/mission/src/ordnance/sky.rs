//! The Fletcher's two strikes. The Artillery Strike is one bomb on the beacon. The Strafing Run comes in low along a
//! lane and its two guns walk it: every round flies on its own, and the first thing in its way takes it, whether a
//! creature, cover, the soil or the player.

use super::TOLD;
use super::blast::{ARTILLERY, girth, height};
use super::sight::{Met, along, dot, meets, unit_of};
use crate::destruction::collapse::ROUND;
use crate::json::Writer;
use crate::maths::{Random, clamp, hypot, max, min};
use crate::parts::Player;
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::Kind;
use alloc::vec::Vec;

/// When the bomb hits, and when the guns open, from the throw.
pub(crate) const HIT: f64 = 3.4;
const OPENS: f64 = 2.6;
const LONG: f64 = 36.;
const HALF: f64 = 3.5;
const COUNT: u32 = 156;
const RATE: f64 = 65.;
const SPEED: f64 = 320.;
/// Two direct hits fell an elite light soldier. A single splinter leaves a Minor Skitter alive.
const DIRECT: f64 = 5.5;
const SHARD: f64 = 1.9;
/// What a round takes of a vehicle's hull, where its armour lets it in.
const HULL: f64 = 9.;
const SPLASH: f64 = 1.3;
const FIRING: f64 = COUNT as f64 / RATE;
/// The pass: how far back it opens fire, how fast it flies, and its height as the guns open and stop.
const BACK: f64 = 84.;
const PACE: f64 = 62.;
const TOP: f64 = 42.;
const LOW: f64 = 18.;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Shot {
    at: [f64; 3],
    way: [f64; 3],
    side: i8,
    index: u32,
    left: f64,
    met: Option<Met>,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Pass {
    from: [f64; 3],
    way: [f64; 2],
    /// How much higher it flies to clear what stands under it.
    lift: f64,
    next: u32,
    random: Random,
    shots: Vec<Shot>,
    /// How many rounds each creature has been given, so that they are shared out.
    claims: Vec<(u32, u32)>,
    aims: [[f64; 3]; 2],
}

/// The jet at `t` seconds after its first shot: where it is, and its right, up and back.
struct Craft {
    at: [f64; 3],
    axes: [[f64; 3]; 3],
}
impl Craft {
    fn place(&self, [x, y, z]: [f64; 3]) -> [f64; 3] {
        let [right, up, nose] = self.axes;
        core::array::from_fn(|i| self.at[i] + x * right[i] + y * up[i] + z * nose[i])
    }
}

fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

impl Pass {
    fn craft(&self, t: f64) -> Craft {
        let [dx, dz] = self.way;
        let sink = (TOP - LOW) / FIRING;
        let after = max(0., t - FIRING);
        let on = -BACK + PACE * t;
        let up = if t < FIRING { LOW + sink * (FIRING - t) } else { LOW - sink * after + 15. * after * after };
        let climb = 30. * after - sink;
        let nose = unit_of([dx * PACE, climb, dz * PACE]);
        let roll = 0.05 * libm::sin(t * 2.3) - 0.95 * clamp(after * 0.8, 0., 1.);
        let right = unit_of(cross([0., 1., 0.], nose));
        let over = cross(nose, right);
        let (cos, sin) = (libm::cos(roll), libm::sin(roll));
        let axes = [
            core::array::from_fn(|i| right[i] * cos + over[i] * sin),
            core::array::from_fn(|i| over[i] * cos - right[i] * sin),
            nose,
        ];
        Craft { at: [self.from[0] + dx * on, self.from[1] + up + self.lift, self.from[2] + dz * on], axes }
    }
    /// Metres along the lane, and to its right.
    fn lane(&self, x: f64, z: f64) -> [f64; 2] {
        let ([dx, dz], [px, pz]) = (self.way, [x - self.from[0], z - self.from[2]]);
        [px * dx + pz * dz, pz * dx - px * dz]
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, age: f64) {
        let craft = self.craft(age - OPENS);
        let vector = |out: &mut Writer<'_>, key: &'static str, value: [f64; 3]| {
            out.open(key, "[");
            for part in value {
                out.number("", part);
            }
            out.close("]");
        };
        out.open("jet", "{");
        vector(out, "at", craft.at);
        for (key, axis) in ["right", "up", "nose"].into_iter().zip(craft.axes) {
            vector(out, key, axis);
        }
        for (key, aim) in ["left", "other"].into_iter().zip(self.aims) {
            vector(out, key, aim);
        }
        out.close("}");
        out.whole("fired", self.next);
        out.open("lane", "{");
        for (key, value) in [("x", self.from[0]), ("z", self.from[2]), ("dx", self.way[0]), ("dz", self.way[1])] {
            out.number(key, value);
        }
        out.close("}");
        out.open("shots", "[");
        for shot in &self.shots {
            out.open("", "[");
            for part in shot.at.into_iter().chain(shot.way) {
                out.number("", part);
            }
            out.close("]");
        }
        out.close("]");
    }
}

impl Run {
    /// The bomb. Whether it is still to come, or its jet still in the sky.
    pub(crate) fn artillery(&mut self, age: f64, dt: f64, at: [f64; 3], army: Option<crate::conquest::Side>) -> bool {
        if age >= HIT && age - dt < HIT {
            self.strike_charge(at, &ARTILLERY, army);
            self.happened("bomb", at, [0., 1., 0.], "soil", 0.);
        }
        age < HIT + 0.95 + TOLD
    }

    /// The lane starts just short of the beacon and runs away from whoever threw it.
    pub(crate) fn strafe_pass(&self, [x, y, z]: [f64; 3], yaw: f64, seed: u32) -> Pass {
        let way = [libm::sin(yaw), -libm::cos(yaw)];
        let mut pass = Pass {
            from: [x - 2. * way[0], y, z - 2. * way[1]],
            way,
            lift: 0.,
            next: 0,
            random: Random { state: seed },
            shots: Vec::new(),
            claims: Vec::new(),
            aims: [[0., -1., 0.]; 2],
        };
        // It flies higher when a hill or a tower stands under it, wing tip to wing tip.
        let mut lift = 0.;
        let mut t = -1.3;
        while t < FIRING + 3. {
            let craft = pass.craft(t);
            for side in [-7., 0., 7.] {
                let [x, y, z] = craft.place([side, 0., 0.]);
                if self.land.as_ref().is_some_and(|land| land.open(x, z)) {
                    lift = max(lift, self.floor_under(x, z, 200.) + 7. - y);
                }
            }
            t += 0.05;
        }
        pass.lift = lift;
        pass
    }

    /// Where a round is meant to go. The guns sweep the lane, and one of three is loose; the others take a creature.
    fn strafe_aim(&self, pass: &mut Pass, index: u32, side: f64) -> [f64; 3] {
        let far = (f64::from(index) + 0.5) / f64::from(COUNT) * LONG;
        let sway = 1.45 * libm::sin(f64::from(index) * 0.145) + side * 1.05;
        let mut best: Option<(usize, f64)> = None;
        if !index.is_multiple_of(3) {
            for (at, foe) in self.host.iter().enumerate() {
                if foe.hp <= 0. || foe.phased() || foe.t < 0. || foe.kind == Kind::Nest {
                    continue;
                }
                let [along, across] = pass.lane(foe.x, foe.z);
                let off = hypot(&[along - far, (across - sway) * 0.6]);
                let share = if foe.kind == Kind::Skitter { 2 } else { 3 };
                let given = pass.claims.iter().find(|(id, _)| *id == foe.id).map_or(0, |(_, given)| *given);
                let inside = across.abs() <= HALF + 0.3 && (-0.5..=LONG + 0.5).contains(&along);
                if inside && off < best.map_or(3.4, |(_, near)| near) && given < share {
                    best = Some((at, off));
                }
            }
        }
        let mut loose = || pass.random.draw() + pass.random.draw() - 1.;
        if let Some((at, _)) = best {
            let foe = &self.host[at];
            let to = [loose() * 0.55, loose() * 0.3, loose() * 0.55];
            let [px, pz] = self.prey_at(foe);
            let gap = max(0.5, hypot(&[px - foe.x, pz - foe.z]));
            // It leads what is walking at a soldier.
            let lead = if foe.kind == Kind::Skitter { 0.64 } else { 0.42 };
            let (dx, dz) = ((px - foe.x) / gap * lead, (pz - foe.z) / gap * lead);
            let id = foe.id;
            let aim = [
                foe.x + dx + to[0],
                self.footing_of(at) + foe.ordeal.up() + height(foe.kind) * 0.5 + to[1],
                foe.z + dz + to[2],
            ];
            match pass.claims.iter_mut().find(|(claimed, _)| *claimed == id) {
                Some((_, given)) => *given += 1,
                None => pass.claims.push((id, 1)),
            }
            return aim;
        }
        let on = far + loose() * 1.2;
        let off = clamp(sway + loose() * 1.1, -HALF, HALF);
        let [dx, dz] = pass.way;
        let (x, z) = (pass.from[0] + on * dx - off * dz, pass.from[2] + on * dz + off * dx);
        [x, self.floor_under(x, z, 24.), z]
    }

    fn strafe_shot(&self, pass: &mut Pass, index: u32) -> Shot {
        let side: i8 = if index.is_multiple_of(2) { 1 } else { -1 };
        let craft = pass.craft(f64::from(index) / RATE);
        let breech = craft.place([f64::from(side) * 2.42, -1., 0.27]);
        let aim = self.strafe_aim(pass, index, f64::from(side));
        let way = unit_of([aim[0] - breech[0], aim[1] - breech[1], aim[2] - breech[2]]);
        pass.aims[usize::from(side > 0)] = way;
        let at = along(breech, way, 2.6);
        let met = self.met(at, way, 170.);
        Shot { at, way, side, index, left: met.map_or(170., |met| met.far), met }
    }

    /// Whether the pass is still in the sky or on the ground.
    pub(crate) fn strafe(&mut self, pass: &mut Pass, age: f64, dt: f64) -> bool {
        let clock = age - OPENS;
        while pass.next < COUNT && clock >= f64::from(pass.next) / RATE - 1e-9 {
            let shot = self.strafe_shot(pass, pass.next);
            if pass.next == 0 {
                self.happened("guns", shot.at, shot.way, "sky", 0.);
                self.loud(pass.from[0], pass.from[2]);
            }
            pass.next += 1;
            pass.shots.push(shot);
        }
        let mut shots = core::mem::take(&mut pass.shots);
        let there = self.standing();
        shots.retain_mut(|shot| self.strafe_fly(shot, clock, dt, &there));
        pass.shots = shots;
        clock < FIRING + 5.
    }

    fn strafe_fly(&mut self, shot: &mut Shot, clock: f64, dt: f64, there: &[(usize, Player)]) -> bool {
        let step = SPEED * min(dt, max(0., clock - f64::from(shot.index) / RATE));
        let mut reach = min(step, shot.left);
        let mut done = shot.left <= step && shot.met.is_some();
        let (mut struck, mut mine) = (None, None);
        for (index, foe) in self.host.iter().enumerate() {
            if foe.hp <= 0. && foe.ordeal.toss.is_none() || foe.phased() || foe.t < 0. || foe.ordeal.gone.is_some() {
                continue;
            }
            let foot = [foe.x, self.footing_of(index) + foe.ordeal.up(), foe.z];
            let wide = girth(foe.kind) * 1.1;
            if let Some(far) = meets(shot.at, shot.way, foot, wide, height(foe.kind) * 1.12, reach) {
                (reach, struck, done) = (far, Some(index), true);
            }
        }
        for (seat, me) in there {
            let foot = [me.x, me.motion.height - self.crater_depth(me.x, me.z), me.z];
            if let Some(far) = meets(shot.at, shot.way, foot, 0.38, 1.77, reach) {
                (reach, struck, mine, done) = (far, None, Some(*seat), true);
            }
        }
        let mut hull = None;
        for car in &self.vehicles {
            if let Some(contact) = car.intercept(shot.at, shot.way, reach) {
                (reach, struck, mine, hull, done) = (contact.at, None, None, Some(car.id), true);
            }
        }
        shot.at = along(shot.at, shot.way, reach);
        shot.left -= reach;
        if let Some(id) = hull {
            shot.met = None;
            self.hit_hull(id, HULL, shot.at, true);
            self.happened("roundHit", shot.at, shot.way.map(|part| -part), "metal", 0.);
        }
        if !done {
            return shot.left > 0.;
        }
        self.strafe_land(shot, struck, mine, there);
        false
    }

    /// One round, or the splinters of one, in a creature. One still falling is knocked about by the rest.
    pub(crate) fn round_in(&mut self, index: usize, harm: f64, way: [f64; 3], source: crate::casualty::Blast) {
        let foe = &self.host[index];
        let light = if foe.kind == Kind::Skitter { 1. / 0.62 } else { 1. };
        if foe.kind == Kind::Soldier {
            self.splash_soldier(index, 9., harm, source);
            return;
        }
        if foe.kind == Kind::Bulwark {
            return;
        }
        if foe.kind == Kind::Nest {
            return self.pound(index, harm);
        }
        let hard = min(1., harm / 5.);
        let [a, b] = [self.random.draw(), self.random.draw()];
        let dead = foe.hp <= 0.;
        let ordeal = &mut self.host[index].ordeal;
        if dead {
            let push = 3.4 * hard * light;
            ordeal.knock([way[0] * push, (1.1 + 1.9 * a) * hard, way[2] * push], (b - 0.5) * 7. * hard);
            return;
        }
        let heavy = harm >= 4.;
        let push = (if heavy { 4.6 + 2.4 * a } else { 1.5 }) * light;
        let up = if heavy { 1.7 + 2.1 * b } else { 0.7 };
        let spin = (if a < 0.5 { -1. } else { 1. }) * (1.4 + 3. * b) * min(1., harm / 6.);
        ordeal.throw([way[0] * push, up, way[2] * push], spin);
        self.pound(index, harm);
    }

    fn strafe_land(&mut self, shot: &Shot, struck: Option<usize>, mine: Option<usize>, there: &[(usize, Player)]) {
        let [x, y, z] = shot.at;
        if let Some(index) = struck {
            self.round_in(index, DIRECT, shot.way, crate::casualty::Blast::Strike);
            self.happened("roundFlesh", shot.at, shot.way, "flesh", 0.);
        }
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if Some(index) == struck || foe.phased() || foe.t < 0. || foe.ordeal.gone.is_some() {
                continue;
            }
            let foot = self.footing_of(index) + foe.ordeal.up();
            let over = max(max(0., y - foot - height(foe.kind)), foot - y);
            let far = hypot(&[foe.x - x, foe.z - z, over]);
            if far < SPLASH {
                let flat = max(0.01, hypot(&[foe.x - x, foe.z - z]));
                let way = [(foe.x - x) / flat, 0.3, (foe.z - z) / flat];
                self.round_in(index, SHARD * (1. - far / SPLASH), way, crate::casualty::Blast::Strike);
            }
        }
        for &(seat, me) in there {
            let foot = me.motion.height - self.crater_depth(me.x, me.z);
            let far = hypot(&[me.x - x, me.z - z, max(max(0., y - foot - 1.77), foot - y)]);
            let hurt = if mine == Some(seat) { 34. } else { 12. * (1. - far / SPLASH) };
            if hurt > 0. {
                self.as_commander(seat, |run| {
                    if run.gunner.is_none() {
                        run.brunt.push(shot.way[0] * 2.4, shot.way[2] * 2.4);
                    }
                    // A hull takes a round once: from the one of its crew it hit, or else from the first of them.
                    if !run.crew().any(|own| mine == Some(own.seat) || mine != Some(seat) && own.seat < seat) {
                        run.harm(Cause::Gunfire, x - shot.way[0], z - shot.way[2], hurt);
                    }
                });
            }
        }
        let Some(met) = shot.met.filter(|_| struck.is_none() && mine.is_none()) else { return };
        let (face, on) = (self.facing_of(&met), self.stuff_of(&met));
        if met.solid.is_some() {
            self.shoot_land(along(shot.at, shot.way, -0.5), shot.way, 1.5, 1);
            self.pummel(shot.at, ROUND);
        }
        // A shallow hit on a solid, and now and then one on soil, sends what is left of the round whining off.
        let flat = -dot(face, shot.way);
        let off = if met.solid.is_some() { flat < 0.62 } else { shot.index % 9 == 4 };
        self.happened(if off { "roundOff" } else { "roundHit" }, shot.at, face, on, 0.);
    }
}

#[cfg(test)]
mod tests {
    use super::{Kind, Run, Shot};
    use crate::rank::{Class, Rank};
    use crate::{Options, Profile};

    #[test]
    fn two_direct_hits_fell_an_elite_while_one_splinter_spares_a_skitter() {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 1847);
        let elite = run.enlist(Class::Light, Rank::Elite, 40., 0., 0.);
        let grazed = run.spawn(Kind::Skitter, 40.05, 0., 0.);
        let at = [40., run.footing_of(elite), 0.];
        let shot = Shot { at, way: [0., -1., 0.], side: 1, index: 0, left: 0., met: None };
        run.strafe_land(&shot, Some(elite), None, &[]);
        assert_eq!(run.host[elite].hp, 5.5);
        assert!(run.host[grazed].hp > 0. && run.host[grazed].hp < run.host[grazed].full);
        run.strafe_land(&shot, Some(elite), None, &[]);
        assert_eq!(run.host[elite].hp, 0.);
    }
}
