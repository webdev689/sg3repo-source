//! Soldiers on the player's side, sent down to a field: each runs to its post, shoots at the nearest enemy it can
//! see, and climbs aboard a vehicle when told to. Nobody aims at them yet, so they do not fall.

use crate::faction::RADIUS;
use crate::json::Writer;
use crate::maths::{hypot, max};
use crate::run::Run;
use crate::tables::Kind;

const PACE: f64 = 4.6;
/// How far one shoots, the seconds between bursts, the rounds in one and the seconds between them.
const RANGE: f64 = 34.;
const REST: f64 = 1.5;
const BURST: u32 = 3;
const BEAT: f64 = 0.13;
/// What a round takes, and how many in ten find their mark.
const ROUND: f64 = 0.75;
const LUCK: f64 = 0.55;
/// Seconds between one stepping out of the ring and the next.
const APART: f64 = 0.75;
const CHEST: f64 = 1.36;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Ally {
    pub name: &'static str,
    pub x: f64,
    pub z: f64,
    /// Seconds since it stepped out, below zero until it does.
    pub t: f64,
    pub post: [f64; 2],
    pub facing: f64,
    pub heading: f64,
    /// Metres walked, for its stride.
    pub step: f64,
    pub moving: bool,
    pub aim: Option<[f64; 3]>,
    pub fired: Option<f64>,
    tracer: [f64; 3],
    cool: f64,
    burst: u32,
    /// The vehicle it is to climb into, and whether it has.
    pub ride: Option<u32>,
    pub aboard: bool,
}

impl Run {
    /// Soldiers step out one after another where a transmitter sets them down, each with a post to run to.
    pub(crate) fn send_allies(&mut self, from: [f64; 2], posts: &[(&'static str, [f64; 2])]) {
        for (i, &(name, post)) in posts.iter().enumerate() {
            let facing = libm::atan2(post[0] - from[0], from[1] - post[1]);
            self.allies.push(Ally {
                name,
                x: from[0],
                z: from[1],
                t: -(i as f64) * APART,
                post,
                facing,
                heading: facing,
                step: 0.,
                moving: false,
                aim: None,
                fired: None,
                tracer: [0.; 3],
                cool: 0.6 + i as f64 * 0.4,
                burst: 0,
                ride: None,
                aboard: false,
            });
        }
    }

    /// Everyone climbs aboard a vehicle.
    pub(crate) fn board_allies(&mut self, ride: u32) {
        for ally in &mut self.allies {
            ally.ride = Some(ride);
        }
    }

    pub(crate) fn allies_act(&mut self, dt: f64) {
        for index in 0..self.allies.len() {
            let mut ally = self.allies[index];
            let was = ally.t;
            ally.t += dt;
            if ally.t >= 0. && !ally.aboard {
                if was < 0. || was == 0. && index == 0 {
                    self.enemy_sound("arrive", ally.x, ally.z);
                }
                self.ally_moves(&mut ally, dt);
                self.ally_fights(&mut ally, dt);
            }
            self.allies[index] = ally;
        }
    }

    fn ally_moves(&self, ally: &mut Ally, dt: f64) {
        let door = ally.ride.and_then(|id| self.vehicle(id));
        // The side of the hull it is already on.
        let goal = door.map_or(ally.post, |car| {
            let side = if car.local(ally.x, ally.z)[0] < 0. { -1. } else { 1. };
            let at = car.point([side * (car.frame.size()[0] + 0.55), 0., 0.2]);
            [at[0], at[2]]
        });
        let (dx, dz) = (goal[0] - ally.x, goal[1] - ally.z);
        let far = hypot(&[dx, dz]);
        ally.moving = far > 0.25 && door.is_none_or(|car| car.gap(ally.x, ally.z) > 0.75);
        if !ally.moving {
            ally.aboard = door.is_some();
            return;
        }
        let stride = if far < PACE * dt { far } else { PACE * dt };
        let heading = libm::atan2(dx, -dz);
        // Straight on, or round whatever is in the way.
        for turn in [0., 0.7, -0.7, 1.4, -1.4] {
            let way = heading + turn;
            let (x, z) = (ally.x + libm::sin(way) * stride, ally.z - libm::cos(way) * stride);
            if !self.apron_blocked(x, z, RADIUS) {
                (ally.x, ally.z, ally.heading) = (x, z, way);
                ally.step += stride;
                break;
            }
        }
        if ally.aim.is_none() {
            ally.facing = ally.heading;
        }
    }

    fn ally_fights(&mut self, ally: &mut Ally, dt: f64) {
        ally.cool = max(0., ally.cool - dt);
        if ally.cool > 0. {
            return;
        }
        let from = [ally.x, CHEST, ally.z];
        let seen = |foe: &&crate::parts::Enemy| {
            foe.kind == Kind::Soldier && foe.hp > 0. && foe.t >= 0. && self.rifle_sight(from, [foe.x, 1.2, foe.z])
        };
        let gap = |foe: &crate::parts::Enemy| hypot(&[foe.x - ally.x, foe.z - ally.z]);
        let nearest = self.host.iter().filter(seen).min_by(|a, b| gap(a).total_cmp(&gap(b)));
        let Some((id, at)) = nearest.filter(|foe| gap(foe) < RANGE).map(|foe| (foe.id, [foe.x, 1.2, foe.z])) else {
            (ally.aim, ally.burst) = (None, 0);
            return;
        };
        ally.aim = Some(at);
        ally.facing = libm::atan2(at[0] - ally.x, ally.z - at[2]);
        ally.fired = Some(self.t);
        ally.burst += 1;
        ally.cool = if ally.burst.is_multiple_of(BURST) { REST } else { BEAT };
        let hit = self.random.draw() < LUCK;
        let drift = if hit { 0. } else { 0.7 };
        ally.tracer = [at[0] + drift, at[1] + drift * 0.4, at[2]];
        self.enemy_sound("allyShot", ally.x, ally.z);
        if hit && let Some(index) = self.host.iter().position(|foe| foe.id == id) {
            // Their kills are their own: they never read as the player's streak or mark.
            let (chain, last, kills, kind) = (self.chain, self.last_kill, self.kills, self.hit_kind);
            self.soldier_damage(index, ROUND, 2, &["cross", "back"], ally.tracer, false);
            (self.chain, self.last_kill, self.kills, self.hit_kind) = (chain, last, kills, kind);
        }
    }

    pub(crate) fn write_allies(&self, out: &mut Writer<'_>) {
        fn place(out: &mut Writer<'_>, key: &str, at: [f64; 3]) {
            out.open(key, "[");
            for value in at {
                out.number("", value);
            }
            out.close("]");
        }
        if self.allies.is_empty() {
            return;
        }
        out.open("allies", "[");
        for ally in &self.allies {
            out.open("", "{");
            out.text("name", ally.name);
            for (key, value) in [
                ("x", ally.x),
                ("z", ally.z),
                ("t", ally.t),
                ("facing", ally.facing),
                ("heading", ally.heading),
                ("step", ally.step),
                ("cool", ally.cool),
            ] {
                out.number(key, value);
            }
            out.flag("moving", ally.moving);
            if let Some(aim) = ally.aim {
                place(out, "aim", aim);
            }
            if let Some(fired) = ally.fired {
                out.number("fired", fired);
                place(out, "tracer", ally.tracer);
            }
            out.flag("aboard", ally.aboard);
            out.close("}");
        }
        out.close("]");
    }
}

#[cfg(test)]
#[path = "allies_tests.rs"]
mod tests;
