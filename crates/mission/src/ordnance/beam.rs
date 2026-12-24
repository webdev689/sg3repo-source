//! The Tactical Beam: the commander's own vessel holds overhead, burns one spot of ground and follows the enemies near
//! it. Metres, metres a second, and seconds from the throw.

use super::blast::{girth, height};
use super::guns::SEE;
use super::sight::along;
use crate::destruction::Pit;
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min};
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

pub(crate) const FIRES: f64 = 3.4;
const BURNS: f64 = 8.;
const CORE: f64 = 1.05;
const EDGE: f64 = 2.8;
/// Harm a second in the middle, and at its rim to a creature; then the same for the player, of their hundred.
const HARM: f64 = 26.;
const RIM: f64 = 6.;
const YOU: f64 = 60.;
const YOU_RIM: f64 = 22.;
const SEEK: f64 = 16.;
const PACE: f64 = 6.;
const PUSH: f64 = 16.;
/// It comes no nearer to the player than this, and turns aside from here.
const STAND: f64 = 3.75;
const STEER: f64 = 7.6;
/// The deepest it melts one place.
const DEEP: f64 = 1.25;
/// It comes down at a slant: how far over it is for each metre up.
const LEAN: [f64; 2] = [SEE[0] / SEE[1], SEE[2] / SEE[1]];

/// How hard its edge burns: all of it at the core, nothing at the ring.
fn heat(far: f64) -> f64 {
    if far <= CORE { 1. } else { max(0., 1. - (far - CORE) / (EDGE - CORE)) }
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Beam {
    x: f64,
    z: f64,
    speed: [f64; 2],
    target: Option<u32>,
    /// Where it lands, and whether on a solid.
    foot: Option<([f64; 3], bool)>,
    turn: f64,
    stay: f64,
    ticks: u32,
    /// The last place it melted the soil, and how deep.
    dug: Option<([f64; 2], f64)>,
    burned: Vec<u32>,
    killed: u32,
}

impl Beam {
    pub(crate) const fn over([x, _, z]: [f64; 3]) -> Self {
        Self {
            x,
            z,
            speed: [0.; 2],
            target: None,
            foot: None,
            turn: 0.,
            stay: 0.,
            ticks: 0,
            dug: None,
            burned: Vec::new(),
            killed: 0,
        }
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        if let Some(([x, y, z], solid)) = self.foot {
            out.open("foot", "[");
            for value in [x, y, z] {
                out.number("", value);
            }
            out.close("]");
            out.flag("solid", solid);
            out.number("vx", self.speed[0]);
            out.number("vz", self.speed[1]);
        }
        if let Some(target) = self.target {
            out.whole("target", target);
        }
        out.whole("killed", self.killed);
        out.whole("hurt", self.burned.len() as u32);
    }
}

impl Run {
    /// How near a body stands to the beam. It burns nothing below the thing it is stopped by.
    fn apart_from([fx, fy, fz]: [f64; 3], [x, y, z]: [f64; 3], high: f64, wide: f64) -> f64 {
        let mut near = 99.;
        for part in [0.08, 0.5, 1.] {
            let rel = y + high * part - fy;
            if rel >= -0.35 {
                let [px, _, pz] = along([fx, fy, fz], SEE, max(0., rel) / SEE[1]);
                near = min(near, hypot(&[px - x, pz - z]) - wide);
            }
        }
        max(0., near)
    }

    /// The nearest living enemy to where it burns, one in the open before one at the player's side.
    fn beam_quarry(&self, beam: &Beam) -> Option<usize> {
        let far = |x: f64, z: f64| hypot(&[x - beam.x, z - beam.z]);
        let hunted = |foe: &crate::parts::Enemy| foe.hp > 0. && !foe.phased() && foe.t >= 0.;
        if let Some(id) = beam.target
            && let Some(index) = self.host.iter().position(|foe| foe.id == id)
            && hunted(&self.host[index])
            && far(self.host[index].x, self.host[index].z) <= SEEK + 4.
        {
            return Some(index);
        }
        let mut best: Option<(usize, f64)> = None;
        for (index, foe) in self.host.iter().enumerate() {
            let off = far(foe.x, foe.z);
            let worth = off + if self.near(foe.x, foe.z) < STAND { 4. } else { 0. };
            if hunted(foe) && off < SEEK && best.is_none_or(|(_, least)| worth < least) {
                best = Some((index, worth));
            }
        }
        best.map(|(index, _)| index)
    }

    fn beam_steer(&mut self, beam: &mut Beam, dt: f64) {
        let quarry = self.beam_quarry(beam);
        beam.target = quarry.map(|index| self.host[index].id);
        let me = self.player;
        let foot = me.motion.height - self.crater_depth(me.x, me.z);
        let high = clamp(foot + 0.9 - self.soil(beam.x, beam.z), 0., 4.);
        let [lx, lz] = LEAN.map(|lean| lean * high);
        let mut way = if let Some(index) = quarry {
            // One at the player's side it burns with its edge, from as near as it will come.
            let (ox, oz) = (self.host[index].x - me.x, self.host[index].z - me.z);
            let out = max(1., STAND / max(0.01, hypot(&[ox, oz])));
            let near = if out > 1. { 1. } else { 0. };
            let to = [me.x + ox * out - lx * near - beam.x, me.z + oz * out - lz * near - beam.z];
            let far = max(1e-6, hypot(&to));
            to.map(|part| part / far * min(PACE, far * 7.))
        } else {
            // With nothing to follow it wanders slowly where it is.
            beam.turn += dt * 0.9;
            [0.8 * libm::cos(beam.turn * 2.1), 0.8 * libm::sin(beam.turn * 1.7)]
        };
        // It goes round the player, not over them, measured where it passes their chest.
        let (px, pz) = (beam.x + lx - me.x, beam.z + lz - me.z);
        let gap = max(0.01, hypot(&[px, pz]));
        if gap < STEER {
            let (nx, nz) = (px / gap, pz / gap);
            let inward = -(way[0] * nx + way[1] * nz);
            let k = clamp((STEER - gap) / (STEER - STAND), 0., 1.);
            if inward > 0. {
                let side = if way[1] * nx - way[0] * nz >= 0. { 1. } else { -1. };
                way[0] += (nx - nz * side) * inward * k;
                way[1] += (nz + nx * side) * inward * k;
            }
            // Walk at it and it backs away. Run at it and you catch it.
            let solid = beam.foot.is_some_and(|(_, solid)| solid);
            let back = if solid { 0. } else { clamp((STAND - gap) * 16., 0., PACE) };
            if back > 0. {
                let on = beam.speed[0] * nx + beam.speed[1] * nz;
                if on < 0. {
                    beam.speed = [beam.speed[0] - nx * on, beam.speed[1] - nz * on];
                }
                way = [way[0] + nx * back, way[1] + nz * back];
                let fast = hypot(&way);
                if fast > PACE {
                    way = way.map(|part| part * PACE / fast);
                }
            }
        }
        let turn = [way[0] - beam.speed[0], way[1] - beam.speed[1]];
        let hard = hypot(&turn);
        let k = if hard > PUSH * dt { PUSH * dt / hard } else { 1. };
        beam.speed = [beam.speed[0] + turn[0] * k, beam.speed[1] + turn[1] * k];
        let (x, z) = (beam.x + beam.speed[0] * dt, beam.z + beam.speed[1] * dt);
        let went = hypot(&[x - beam.x, z - beam.z]);
        let [west, north, east, south] = self.land.as_ref().map_or([-52., -74., 52., 74.], |land| land.corners());
        (beam.x, beam.z) = (clamp(x, west + 2., east - 2.), clamp(z, north + 2., south - 2.));
        beam.stay = if went < 0.4 * dt { beam.stay + dt } else { 0. };
    }

    fn beam_burn(&mut self, beam: &mut Beam, foot: [f64; 3], dt: f64) {
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.phased() || foe.t < 0. || foe.kind == Kind::Bulwark || foe.ordeal.gone.is_some() {
                continue;
            }
            let at = [foe.x, self.footing_of(index) + foe.ordeal.up(), foe.z];
            let far = Self::apart_from(foot, at, height(foe.kind), girth(foe.kind));
            if far >= EDGE {
                continue;
            }
            let (id, stood) = (foe.id, foe.hp > 0.);
            if far < CORE {
                if stood {
                    self.host[index].ordeal.char = min(1., self.host[index].ordeal.char + dt * 7.);
                    self.sear(index, HARM * dt);
                    self.settle_harm(index);
                }
                if self.host[index].hp <= 0. && self.host[index].kind != Kind::Soldier {
                    self.leave(index, true);
                }
            } else {
                self.scorch(index, if stood { RIM * heat(far) * dt } else { 0. }, 2.8);
            }
            if stood && !beam.burned.contains(&id) {
                beam.burned.push(id);
            }
            if stood && self.host[index].hp <= 0. {
                beam.killed += 1;
            }
        }
        let me = self.player;
        let at = [me.x, me.motion.height - self.crater_depth(me.x, me.z), me.z];
        let far = Self::apart_from(foot, at, 1.7, 0.3);
        if far < EDGE {
            self.singe(if far < CORE { YOU } else { YOU_RIM * heat(far) } * dt, [foot[0], foot[2]]);
        }
    }

    /// Ten times a second: what it rests on heats and gives way, and the soil under it melts down.
    fn beam_cut(&mut self, beam: &mut Beam, foot: [f64; 3], solid: bool) {
        let t = self.t;
        if let Some(land) = &mut self.land {
            let struck = land.field.melt(foot, CORE, t);
            for (at, broke) in struck {
                self.splinter(at, broke);
            }
        }
        let [x, _, z] = foot;
        if solid || self.land.as_ref().is_none_or(|land| !land.digs(x, z)) {
            return;
        }
        let held = beam.stay > 0.25;
        match beam.dug {
            Some((at, deep)) if hypot(&[at[0] - x, at[1] - z]) < 1.1 => {
                if held && deep < DEEP {
                    let deep = min(DEEP, deep + 0.09);
                    beam.dug = Some((at, deep));
                    self.damage.dig_pit(Pit { x: at[0], z: at[1], radius: 1.15, depth: deep, lip: 0.05, to: None });
                }
            }
            last => {
                let to = last.map(|(at, _)| at).filter(|at| hypot(&[at[0] - x, at[1] - z]) < 3.);
                self.damage.dig_pit(Pit { x, z, radius: 0.95, depth: 0.42, lip: 0.05, to });
                beam.dug = Some(([x, z], 0.42));
            }
        }
    }

    /// Whether the beam is still to come or burning.
    pub(crate) fn beam(&mut self, beam: &mut Beam, age: f64, dt: f64) -> bool {
        if age < FIRES {
            return true;
        }
        if beam.foot.is_none() {
            let foot = self.beneath_vessel(beam.x, beam.z);
            beam.foot = Some(foot);
            self.happened("beamOn", foot.0, SEE, "sky", 0.);
            self.shake = max(self.shake, 0.55 * max(0., 1. - self.near(beam.x, beam.z) / 40.));
            for i in 0..9 {
                let a = f64::from(i) * 0.7;
                let [out, along_z, up] = [self.draw_fire(), self.draw_fire(), self.draw_fire()];
                let speed = [libm::cos(a) * 3. * (1. + out), 3. + 3. * up, libm::sin(a) * 3. * (1. + along_z)];
                self.works.fire.emit([foot.0[0], foot.0[1] + 0.3, foot.0[2]], speed, 0.5, true, self.t);
            }
        }
        if age >= FIRES + BURNS {
            if let Some((at, solid)) = beam.foot {
                self.happened("beamOff", at, SEE, if solid { "wall" } else { "soil" }, f64::from(beam.killed));
            }
            return false;
        }
        self.beam_steer(beam, dt);
        let foot = self.beneath_vessel(beam.x, beam.z);
        beam.foot = Some(foot);
        let (at, solid) = foot;
        self.beam_burn(beam, at, dt);
        if beam.ticks.is_multiple_of(6) {
            self.beam_cut(beam, at, solid);
        }
        beam.ticks += 1;
        if self.draw_fire() < dt * 3.4 {
            let (turn, fast) = (self.draw_fire() * core::f64::consts::TAU, 2.6 + 3. * self.draw_fire());
            let (cos, sin) = (libm::cos(turn), libm::sin(turn));
            let from = [at[0] + cos * 0.6, at[1] + 0.25, at[2] + sin * 0.6];
            let up = 2.6 + 2.6 * self.draw_fire();
            self.works.fire.emit(from, [cos * fast, up, sin * fast], 0.5, true, self.t);
        }
        // The melted soil behind it goes on burning at its sides.
        if !solid && self.draw_fire() < dt * 4.5 {
            let [vx, vz] = beam.speed;
            let n = max(0.01, hypot(&[vx, vz]));
            let side = if self.draw_fire() < 0.5 { -1.15 } else { 1.15 };
            let (x, z) = (at[0] - vz / n * side, at[2] + vx / n * side);
            let fuel = 0.7 + 0.7 * self.draw_fire();
            let y = self.soil(x, z);
            self.soak([x, y, z], [0., 1., 0.], None, fuel, 0.7);
        }
        true
    }
}
