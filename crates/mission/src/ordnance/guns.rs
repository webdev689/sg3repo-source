//! Heavy orbital support: the vessel's own guns. The Orbital Barrage falls wide round the beacon, the Walking Barrage
//! goes forward salvo by salvo, and the railcannon picks the biggest enemy near the beacon. Every round's time and
//! place is worked out once from the throw, so that everyone sees the same ones fall.

use super::blast::{ORBITAL_SHELL, SLUG, WALKING_SHELL};
use super::ranks::{RAIL_REACH, SALVOS, SPREAD, at as ranked};
use super::sight::{along, unit_of};
use super::{LOCK, RAILCANNON, TOLD, WALKING};
use crate::conquest::Side;
use crate::json::Writer;
use crate::maths::{Random, hypot, min};
use crate::parts::Enemy;
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;
use core::f64::consts::TAU;

/// The seconds a shell is seen falling, and a slug.
const FALL: f64 = 1.15;
const SLUG_FALL: f64 = 0.05;
/// The seconds from the lock to the railcannon's shot.
const AIMS: f64 = 1.25;
/// The way up to the vessel from any point of the ground, one metre long.
pub(crate) const SEE: [f64; 3] = [0.269_273_939_226_447_9, 0.817_794_926_539_582_4, -0.508_628_551_872_179_4];
/// The way up to the guns an enemy observer calls on: as high as the vessel, on the other side of the sky. The page
/// tells whose a round is by the way its event says.
const ACROSS: [f64; 3] = [-SEE[0], SEE[1], -SEE[2]];

/// A forward observer gets one short, tight salvo on the marked group.
pub(crate) const BATTERY_REACH: f64 = 9.;
/// How a call is fired, in seconds after the lock and metres round the beacon.
struct Order {
    first: f64,
    salvos: u32,
    shells: u32,
    gap: f64,
    rest: f64,
    reach: f64,
    step: f64,
}
const fn order(piece: u32, rank: u32) -> Order {
    let (salvos, wide) = (ranked(SALVOS, rank), ranked(SPREAD, rank));
    let rail = ranked(RAIL_REACH, rank);
    match piece {
        RAILCANNON => Order { first: AIMS, salvos: 1, shells: 1, gap: 0., rest: 0., reach: rail, step: 0. },
        WALKING => Order { first: 5.45, salvos, shells: 3, gap: 1., rest: 3., reach: 12.5 * wide, step: 25. },
        _ => Order { first: 8.45, salvos, shells: 3, gap: 1., rest: 2.5, reach: 36. * wide, step: 0. },
    }
}

/// How far round its beacon a call of the vessel's guns falls, or finds its mark.
pub(crate) const fn falls_within(piece: u32, rank: u32) -> f64 {
    order(piece, rank).reach
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Round {
    x: f64,
    z: f64,
    /// When it lands, on the strike's own clock.
    at: f64,
    gun: u32,
    salvo: u32,
    /// Where it will burst, once it is fired.
    foot: Option<[f64; 3]>,
    solid: bool,
    done: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Salvo {
    rounds: Vec<Round>,
    /// How many salvos it is, and how far round the beacon each falls.
    salvos: u32,
    reach: f64,
    /// The enemy the railcannon is on, by its number.
    target: Option<u32>,
}

impl Salvo {
    pub(crate) fn planned(piece: u32, rank: u32, [x, _, z]: [f64; 3], yaw: f64, seed: u32, battery: bool) -> Self {
        let mut pattern = order(piece, rank);
        if battery {
            pattern.salvos = 1;
            pattern.reach = BATTERY_REACH;
        }
        let Order { first, salvos, shells, gap, rest, reach, step } = pattern;
        let mut random = Random { state: seed };
        let mut rounds: Vec<Round> = Vec::new();
        for salvo in 0..salvos {
            let on = step * f64::from(salvo);
            let (cx, cz) = (x + libm::sin(yaw) * on, z - libm::cos(yaw) * on);
            for gun in 0..shells {
                let mut to = [cx, cz];
                if piece != RAILCANNON && (!battery || gun > 0) {
                    for _ in 0..24 {
                        let (turn, far) = (random.draw() * TAU, reach * roots::sqrt(random.draw()));
                        to = [cx + libm::cos(turn) * far, cz + libm::sin(turn) * far];
                        // Two of one salvo never fall in the same hole.
                        let clear = min(11., reach * 0.8);
                        let mates = rounds.iter().filter(|round| round.salvo == salvo);
                        if mates.into_iter().all(|round| hypot(&[round.x - to[0], round.z - to[1]]) > clear) {
                            break;
                        }
                    }
                }
                let at = LOCK + first + f64::from(salvo) * (f64::from(shells - 1) * gap + rest) + f64::from(gun) * gap;
                rounds.push(Round { x: to[0], z: to[1], at, gun, salvo, foot: None, solid: false, done: false });
            }
        }
        Self { rounds, salvos, reach, target: None }
    }

    pub(crate) fn imminent(&self, age: f64) -> impl Iterator<Item = [f64; 2]> {
        self.rounds.iter().filter(move |round| !round.done && round.at - age <= 2.65).map(|round| [round.x, round.z])
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, observer: bool) {
        for (done, key) in [(false, "rounds"), (true, "landed")] {
            if done && !observer {
                break;
            }
            out.open(key, "[");
            for round in self.rounds.iter().filter(|round| round.done == done) {
                out.open("", "{");
                out.number("x", round.x);
                out.number("z", round.z);
                out.number("at", round.at);
                out.whole("gun", round.gun);
                out.whole("salvo", round.salvo);
                if let Some([x, y, z]) = round.foot {
                    out.open("foot", "[");
                    for value in [x, y, z] {
                        out.number("", value);
                    }
                    out.close("]");
                }
                out.close("}");
            }
            out.close("]");
        }
        out.whole("salvos", self.salvos);
        out.number("reach", self.reach);
        if let Some(target) = self.target {
            out.whole("target", target);
        }
    }
}

impl Run {
    /// The biggest enemy near the beacon, on foot or a vehicle, and the nearest of those: its number and its place.
    pub(crate) fn biggest(&self, x: f64, z: f64, reach: f64) -> Option<(u32, [f64; 2])> {
        let there = |foe: &&Enemy| foe.hp > 0. && !foe.phased() && foe.t >= 0. && foe.kind != Kind::Nest;
        let afoot = self.host.iter().filter(there).map(|foe| (foe.id, [foe.x, foe.z], foe.full));
        let mut best: Option<(u32, [f64; 2], f64)> = None;
        for (id, at, full) in afoot.chain(self.enemy_hulls().map(|car| (car.id, [car.x, car.z], car.full))) {
            let far = hypot(&[at[0] - x, at[1] - z]);
            let worth = full * 100. - far;
            if far <= reach && best.is_none_or(|(.., most)| worth > most) {
                best = Some((id, at, worth));
            }
        }
        best.map(|(id, at, _)| (id, at))
    }

    /// Where a living enemy is by its number, on foot or a vehicle.
    fn place_of(&self, id: u32) -> Option<[f64; 2]> {
        let afoot = self.host.iter().find(|foe| foe.id == id && foe.hp > 0.).map(|foe| [foe.x, foe.z]);
        afoot.or_else(|| self.enemy_hulls().find(|car| car.id == id).map(|car| [car.x, car.z]))
    }

    /// The first thing a round from the vessel meets on its way down to a point: a roof before the ground under it.
    pub(crate) fn beneath_vessel(&self, x: f64, z: f64) -> ([f64; 3], bool) {
        self.beneath(SEE, x, z)
    }

    /// The first thing met by a round that comes down to a point along the way `up` to the guns that fired it.
    fn beneath(&self, up: [f64; 3], x: f64, z: f64) -> ([f64; 3], bool) {
        let ground = [x, self.soil(x, z), z];
        let far = 34. / up[1];
        let met = self.met(along(ground, up, far), up.map(|part| -part), far + 8.);
        met.map_or((ground, false), |met| (met.at, met.solid.is_some()))
    }

    /// Whether the guns have more to fire or to follow.
    pub(crate) fn salvo(&mut self, salvo: &mut Salvo, piece: u32, age: f64, army: Option<Side>) -> bool {
        let rail = piece == RAILCANNON;
        if rail
            && army.is_none()
            && (LOCK..LOCK + AIMS - 0.1).contains(&age)
            && let Some(strike) = salvo.rounds.first().map(|round| [round.x, round.z])
        {
            // It keeps to the one it picked for as long as that one lives.
            let held = salvo.target.and_then(|id| Some((id, self.place_of(id)?)));
            let on = held.or_else(|| self.biggest(strike[0], strike[1], salvo.reach));
            // A squad rail may follow its mark, but a dead target cannot send it into the
            // friendly line. Break the lock before aiming, never after the slug has left.
            if self.firing_spotter().is_some()
                && on.is_none_or(|(_, [x, z])| {
                    let (foot, blocked) = self.beneath_vessel(x, z);
                    blocked || !self.safe_release(foot, SLUG.push, SLUG_FALL)
                })
            {
                return false;
            }
            let id = on.map(|(id, _)| id);
            if id.is_some() && id != salvo.target {
                self.sound_at("orbAim", strike[0], strike[1]);
            }
            salvo.target = id;
            if let Some((_, at)) = on {
                [salvo.rounds[0].x, salvo.rounds[0].z] = at;
            }
        }
        let fall = if rail { SLUG_FALL } else { FALL };
        let up = if army == Some(Side::Theirs) { ACROSS } else { SEE };
        for round in &mut salvo.rounds {
            if round.done {
                continue;
            }
            if round.foot.is_none() && age >= round.at - fall {
                let (foot, solid) = self.beneath(up, round.x, round.z);
                let radius = if rail { SLUG.push } else { ORBITAL_SHELL.push };
                if !self.safe_release(foot, radius, fall) {
                    round.done = true;
                    continue;
                }
                (round.foot, round.solid) = (Some(foot), solid);
                self.happened(if rail { "slug" } else { "shell" }, foot, up, "sky", f64::from(round.gun));
            }
            if let Some(foot) = round.foot.filter(|_| age >= round.at) {
                round.done = true;
                let charge = match piece {
                    RAILCANNON => &SLUG,
                    WALKING => &WALKING_SHELL,
                    _ => &ORBITAL_SHELL,
                };
                self.strike_charge(foot, charge, army);
                let on = if round.solid { "wall" } else { "soil" };
                self.happened(if rail { "slugHit" } else { "shellHit" }, foot, unit_of(up), on, 0.);
            }
        }
        let last = salvo.rounds.last().map_or(0., |round| round.at);
        age < last + 0.1 + TOLD
    }
}

#[cfg(test)]
#[path = "guns_tests.rs"]
mod tests;
