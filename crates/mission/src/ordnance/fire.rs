//! Burning fuel: it flies, sticks to what it hits, runs downhill, spreads, lights what touches it and burns itself
//! out. The Flamethrower throws it and the Tactical Beam leaves it. Distances in metres, times in seconds.

use super::blast::{girth, height};
use super::sight::{along, dot, unit_of};
use crate::json::Writer;
use crate::maths::{Random, clamp, hypot, max, min};
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;
use core::f64::consts::TAU;

const FALL: f64 = 7.4;
const DRAG: f64 = 0.34;
const LIFE: f64 = 1.55;
/// The harm of one glob's touch. The rest comes from burning.
const TOUCH: f64 = 0.075;
/// What burning does to the player a second, and the longest they go on once out of it.
const ABLAZE: f64 = 9.;
const STILL: f64 = 1.6;
/// The most places that burn at once.
const MOST: usize = 160;
const MOUTH: f64 = 0.09;
/// Ground is lit by squares this wide.
const SQUARE: f64 = 0.52;

#[derive(Clone, Debug, PartialEq)]
struct Glob {
    at: [f64; 3],
    speed: [f64; 3],
    born: f64,
    seed: f64,
    size: f64,
    push: f64,
    met: Vec<u32>,
    /// What broke off a hard face or fell from one.
    loose: bool,
}

#[derive(Clone, Debug, PartialEq)]
struct Patch {
    key: [i32; 3],
    at: [f64; 3],
    way: [f64; 3],
    solid: Option<usize>,
    fuel: f64,
    heat: f64,
    born: f64,
    seed: f64,
    steep: bool,
    next: f64,
    out: Option<f64>,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Fire {
    globs: Vec<Glob>,
    patches: Vec<Patch>,
    random: Random,
    beat: u32,
    serial: u32,
    /// Harm to the player not yet settled, where it came from, and when some last was.
    singed: f64,
    from: [f64; 2],
    told: f64,
    /// How long the player themselves still burns.
    pub(crate) alight: f64,
}

impl Default for Fire {
    fn default() -> Self {
        Self {
            globs: Vec::new(),
            patches: Vec::new(),
            random: Random { state: 77 },
            beat: 0,
            serial: 0,
            singed: 0.,
            from: [0.; 2],
            told: 0.,
            alight: 0.,
        }
    }
}

impl Fire {
    pub(crate) fn emit(&mut self, at: [f64; 3], speed: [f64; 3], push: f64, loose: bool, now: f64) {
        let seed = f64::from(self.serial) * 0.618 % 1. * 50. + self.random.draw();
        self.serial += 1;
        self.globs.push(Glob { at, speed, born: now, seed, size: 1., push, met: Vec::new(), loose });
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        if self.globs.is_empty() && self.patches.is_empty() && self.alight <= 0. {
            return;
        }
        out.open("fire", "{");
        if self.alight > 0. {
            out.number("alight", self.alight);
        }
        out.open("globs", "[");
        for glob in &self.globs {
            out.open("", "[");
            let loose = if glob.loose { 1. } else { 0. };
            for value in
                glob.at.into_iter().chain(glob.speed).chain([glob.born, glob.seed, glob.size, glob.push, loose])
            {
                out.number("", value);
            }
            out.close("]");
        }
        out.close("]");
        out.open("patches", "[");
        for patch in &self.patches {
            out.open("", "[");
            for value in patch.at.into_iter().chain(patch.way).chain([patch.fuel, patch.heat, patch.born, patch.seed]) {
                out.number("", value);
            }
            out.close("]");
        }
        out.close("]");
        out.close("}");
    }
}

fn wide_at(age: f64) -> f64 {
    MOUTH + 0.62 * (1. - libm::exp(-age * 2.6))
}

impl Run {
    pub(crate) fn draw_fire(&mut self) -> f64 {
        self.works.fire.random.draw()
    }

    /// Fuel left on something. What lands on fuel feeds it; what is too much runs on.
    pub(crate) fn soak(&mut self, at: [f64; 3], way: [f64; 3], solid: Option<usize>, fuel: f64, heat: f64) {
        let [x, y, z] = at;
        let square = |along: f64, wide: f64| libm::floor(along / wide) as i32;
        let steep = way[1] < 0.55;
        let key = [
            square(x, SQUARE),
            square(z, SQUARE),
            if steep { 100_000 + square(y, SQUARE) } else { square(y + 40., 1.3) },
        ];
        let (t, fire) = (self.t, &mut self.works.fire);
        if let Some(patch) = fire.patches.iter_mut().find(|patch| patch.key == key) {
            patch.fuel = min(7., patch.fuel + fuel);
            patch.heat = max(patch.heat, heat);
            patch.out = None;
            return;
        }
        if fire.patches.len() >= MOST {
            let least = fire.patches.iter().enumerate().min_by(|a, b| a.1.fuel.total_cmp(&b.1.fuel));
            if let Some((index, _)) = least {
                fire.patches.remove(index);
            }
        }
        let [seed, late] = [fire.random.draw() * 99., fire.random.draw() * 0.2];
        fire.patches.push(Patch {
            key,
            at,
            way,
            solid,
            fuel,
            heat,
            born: t,
            seed,
            steep,
            next: t + 0.25 + late,
            out: None,
        });
    }

    /// Harm from heat, which is told a few times a second and not with every tick.
    pub(crate) fn sear(&mut self, index: usize, harm: f64) {
        self.host[index].ordeal.owed += harm;
    }

    /// Fire on a body: a little harm from the stream, the rest from burning. Nothing is thrown.
    pub(crate) fn scorch(&mut self, index: usize, harm: f64, burn: f64) {
        let foe = &mut self.host[index];
        if foe.kind == Kind::Bulwark || foe.ordeal.gone.is_some() {
            return;
        }
        let dead = foe.hp <= 0.;
        let fresh = foe.ordeal.burn <= 0. && !dead;
        let burn = if dead { min(burn, max(0., 2.6 - (self.t - foe.down_at.unwrap_or(self.t)))) } else { burn };
        foe.ordeal.burn = max(foe.ordeal.burn, burn);
        if !dead {
            foe.ordeal.owed += harm;
        }
        if fresh {
            let (at, size) = ([foe.x, foe.lift + foe.size() * 0.5, foe.z], foe.size());
            self.happened("lit", at, [0., 1., 0.], "flesh", size);
        }
    }

    /// Settles what a creature owes the heat, once it is worth telling or would kill it.
    pub(crate) fn settle_harm(&mut self, index: usize) {
        let foe = &self.host[index];
        let owed = foe.ordeal.owed;
        if owed <= 0. || foe.hp <= 0. || owed < foe.hp && self.t - foe.ordeal.told < 0.2 {
            return;
        }
        let at = [foe.x, foe.lift + foe.ordeal.up() + foe.size() * 0.78 - self.crater_depth(foe.x, foe.z), foe.z];
        let soldier = foe.kind == Kind::Soldier;
        let ordeal = &mut self.host[index].ordeal;
        (ordeal.owed, ordeal.told) = (0., self.t);
        if soldier && owed >= self.host[index].hp {
            self.soldier_damage(index, owed, 2, &["clutch", "crawl"], at, true);
        } else {
            let before = self.host[index].hp;
            self.host[index].hp -= owed;
            self.report_damage(index, before, at, None);
            if self.host[index].hp <= 0. {
                self.kill(index);
            }
        }
        if self.host[index].hp <= 0. {
            let ordeal = &mut self.host[index].ordeal;
            ordeal.burn = max(ordeal.burn, 3.);
        }
    }

    /// Heat on the player, told a few times a second.
    pub(crate) fn singe(&mut self, harm: f64, from: [f64; 2]) {
        let fire = &mut self.works.fire;
        fire.singed += harm;
        fire.from = from;
    }

    /// Fuel that burns on the player, or under them, sets them alight.
    fn light_player(&mut self, harm: f64, from: [f64; 2]) {
        self.singe(harm, from);
        self.works.fire.alight = min(STILL, self.works.fire.alight + 0.16);
    }

    /// What burns and bites the player sets them alight too.
    pub(crate) fn catch_fire(&mut self) {
        self.works.fire.alight = max(self.works.fire.alight, 1.1);
    }

    fn glob(&mut self, glob: &mut Glob, dt: f64) -> bool {
        let t = self.t;
        let age = t - glob.born;
        let far = hypot(&glob.speed) * dt;
        let way = if far > 0. { unit_of(glob.speed) } else { [0., 1., 0.] };
        let size = wide_at(age);
        let met = self.met(glob.at, way, far);
        let reach = met.map_or(far, |met| met.far);
        let [x, y, z] = glob.at;
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.phased() || foe.t < 0. || foe.ordeal.gone.is_some() || glob.met.contains(&foe.id) {
                continue;
            }
            let dead = foe.hp <= 0.;
            let foot = self.footing_of(index) + foe.ordeal.up();
            let lift = clamp(y, foot + 0.1, foot + if dead { 0.5 } else { height(foe.kind) });
            let a = clamp((foe.x - x) * way[0] + (lift - y) * way[1] + (foe.z - z) * way[2], 0., reach);
            let [px, py, pz] = along(glob.at, way, a);
            if hypot(&[px - foe.x, (py - lift) * 0.8, pz - foe.z]) > girth(foe.kind) + size * 0.55 {
                continue;
            }
            glob.met.push(foe.id);
            self.scorch(index, TOUCH * glob.push, 4.2);
            glob.size *= 0.62;
            // Some of it stays on the body, the rest goes on to whatever is behind.
            if glob.size < 0.3 {
                return false;
            }
        }
        let me = self.player;
        let foot = me.motion.height - self.crater_depth(me.x, me.z);
        // What came back off a wall finds the player who stands too close.
        if glob.loose && age > 0.05 && hypot(&[x - me.x, z - me.z]) < 0.5 && y > foot && y < foot + 1.75 {
            self.light_player(1.6, [x, z]);
            return false;
        }
        if let Some(met) = met {
            let face = self.facing_of(&met);
            let hard = -dot(face, way) * hypot(&glob.speed);
            self.soak(met.at, face, met.solid, glob.size * if glob.loose { 0.35 } else { 1. }, 0.62);
            let on = if glob.loose { "loose" } else { "fuel" };
            self.happened("splash", met.at, face, on, hard);
            // It breaks up on a hard face close by: that is what comes back at you.
            if !glob.loose && face[1] < 0.6 && self.draw_fire() < 0.55 {
                let out = 1.6 + 2.6 * self.draw_fire();
                let [east, up, south] = [self.draw_fire(), self.draw_fire(), self.draw_fire()];
                let speed = [
                    face[0] * out + (east - 0.5) * 3.,
                    face[1] * out + 0.8 + 1.6 * up,
                    face[2] * out + (south - 0.5) * 3.,
                ];
                self.works.fire.emit(along(met.at, face, 0.12), speed, 0.4, true, t);
            }
            return false;
        }
        let keep = libm::exp(-DRAG * dt);
        glob.speed = [glob.speed[0] * keep, glob.speed[1] * keep - FALL * dt, glob.speed[2] * keep];
        glob.at = along(glob.at, way, far);
        age < LIFE * if glob.loose { 0.8 } else { 1. }
    }

    /// What is too much for a place runs on: down a wall, or to the lowest way out of a pool.
    fn run_on(&mut self, patch: &mut Patch) {
        patch.next = self.t + 0.22 + self.draw_fire() * 0.16;
        let ([x, y, z], way) = (patch.at, patch.way);
        if patch.steep {
            let part = min(patch.fuel * 0.42, 1.1);
            if part < 0.12 {
                return;
            }
            patch.fuel -= part;
            let from = [x + way[0] * 0.22, y - 0.34 - self.draw_fire() * 0.12, z + way[2] * 0.22];
            let met = self.met(from, unit_of([-way[0], -0.12, -way[2]]), 0.6);
            if let Some(met) = met {
                self.soak(met.at, way, met.solid, part, patch.heat);
                return;
            }
            let floor = self.soil(from[0], from[2]);
            if from[1] - floor < 0.5 {
                self.soak([from[0], floor, from[2]], [0., 1., 0.], None, part, patch.heat);
            } else {
                self.works.fire.emit(from, [way[0] * 0.4, -0.3, way[2] * 0.4], 0.4, true, self.t);
            }
            return;
        }
        // On the flat it creeps.
        let spin = self.draw_fire() * TAU;
        let mut best: Option<([f64; 3], f64)> = None;
        for i in 0..5 {
            let a = spin + f64::from(i) * TAU / 5.;
            let (px, pz) = (x + 0.55 * libm::cos(a), z + 0.55 * libm::sin(a));
            let py = self.soil(px, pz);
            let drop = y - py;
            if (-0.25..=2.6).contains(&drop) && best.is_none_or(|(_, most)| drop > most) {
                best = Some(([px, py, pz], drop));
            }
        }
        if let Some((to, drop)) = best {
            let spare = patch.fuel - if drop > 0.07 { 1.1 } else { 3.1 };
            if spare > 0.25 {
                let part = min(spare * 0.5, 1.2);
                patch.fuel -= part;
                self.soak(to, [0., 1., 0.], None, part, patch.heat * 0.85);
            }
        }
    }

    /// One tick of everything that burns.
    pub(crate) fn burn_ground(&mut self, dt: f64) {
        self.works.fire.beat = self.works.fire.beat.wrapping_add(1);
        let slow = self.works.fire.beat.is_multiple_of(6);
        let mut globs = core::mem::take(&mut self.works.fire.globs);
        globs.retain_mut(|glob| self.glob(glob, dt));
        globs.append(&mut self.works.fire.globs);
        self.works.fire.globs = globs;
        let standing = core::mem::take(&mut self.works.fire.patches);
        for mut patch in standing {
            // What stood under it is gone.
            let held = patch.solid.is_none_or(|id| self.land.as_ref().is_some_and(|land| land.field.stands(id)));
            patch.fuel -= (0.2 + 0.2 * patch.fuel) * dt;
            if patch.fuel <= 0. || !held {
                patch.fuel = 0.;
                patch.out = patch.out.or(Some(self.t));
                patch.heat -= dt * 1.1;
                if patch.heat <= 0. || !held {
                    continue;
                }
            } else {
                patch.heat = min(patch.heat + dt * 2.4, min(1., 0.42 + patch.fuel * 0.3));
            }
            if self.t >= patch.next && patch.fuel > 0. {
                self.run_on(&mut patch);
            }
            if slow && patch.heat >= 0.3 {
                self.burn_near(&patch);
            }
            // One the fuel ran on into while this was away joins it.
            if let Some(met) = self.works.fire.patches.iter().position(|other| other.key == patch.key) {
                let met = self.works.fire.patches.remove(met);
                patch.fuel = min(7., patch.fuel + met.fuel);
                patch.out = None;
            }
            self.works.fire.patches.push(patch);
        }
        if slow {
            self.spread();
        }
        for index in 0..self.host.len() {
            self.settle_harm(index);
        }
        let (dead, me) = (self.dead, self.player);
        let fire = &mut self.works.fire;
        if dead {
            fire.alight = 0.;
        } else if fire.alight > 0. {
            fire.alight = max(0., fire.alight - dt);
            fire.singed += ABLAZE * dt;
            fire.from = [me.x, me.z];
        }
        if fire.singed > 0. && self.t - fire.told >= 0.25 {
            let ([x, z], harm) = (fire.from, core::mem::take(&mut fire.singed));
            fire.told = self.t;
            self.harm(x, z, harm);
        }
    }

    fn burn_near(&mut self, patch: &Patch) {
        let [x, y, z] = patch.at;
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            let foot = self.footing_of(index);
            if !foe.phased()
                && foe.t >= 0.
                && (foot - y).abs() < 1.3
                && hypot(&[foe.x - x, foe.z - z]) < 0.42 + girth(foe.kind)
            {
                self.scorch(index, 0.03 * patch.heat, 3.2);
            }
        }
        let me = self.player;
        let foot = me.motion.height - self.crater_depth(me.x, me.z);
        if (foot - y).abs() < 1.1 && hypot(&[me.x - x, me.z - z]) < 0.62 {
            self.light_player(0.95 * patch.heat, [x, z]);
        }
    }

    /// Fire jumps between bodies that touch.
    fn spread(&mut self) {
        for from in 0..self.host.len() {
            if self.host[from].ordeal.burn <= 0.4 {
                continue;
            }
            let (x, z, lift, wide) = {
                let foe = &self.host[from];
                (foe.x, foe.z, foe.lift, girth(foe.kind))
            };
            for index in 0..self.host.len() {
                let foe = &self.host[index];
                if index != from
                    && foe.hp > 0.
                    && foe.t >= 0.
                    && !foe.phased()
                    && foe.ordeal.burn <= 0.
                    && (foe.lift - lift).abs() < 1.2
                    && hypot(&[foe.x - x, foe.z - z]) < wide + girth(foe.kind) + 0.3
                    && self.draw_fire() < 0.3
                {
                    self.scorch(index, 0., 3.);
                }
            }
        }
    }
}
