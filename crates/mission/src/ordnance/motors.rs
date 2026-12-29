//! The vehicles a commander calls down: where one can land, its fall in its frame, whose it is to drive, and what is
//! left of it once its hull is gone.

use super::ranks::{HULL, at};
use super::{
    MASTIFF, MASTIFF_AUTOCANNON, MASTIFF_CANNON, MASTIFF_LAUNCHER, MEERKAT_AUTOCANNON, MEERKAT_CANNON,
    MEERKAT_LAUNCHER, PANTHER, PANTHER_SUPPLY,
};
use crate::json::Writer;
use crate::maths::{max, min};
use crate::operation::Operation;
use crate::run::Run;
use crate::squad::Cause;
use crate::support::Flight;
use crate::vehicle::arms::Arms;
use crate::vehicle::crash::Ground;
use crate::vehicle::drive::Controls;
use crate::vehicle::roam::Roam;
use crate::vehicle::{Frame, Vehicle};
use alloc::vec::Vec;

/// Seconds a vehicle takes to come down, as in the chase (`dropFrame.ts` draws it), and until its engine turns.
const LANDS: f64 = 2.39;
const LEAVES: f64 = 0.85;
/// How fast it sits down on its springs, metres a second.
const SITS: f64 = -5.4;
/// How much higher or lower than its caller it lands, metres, and how steep the ground under it can be.
const LEVEL: f64 = 1.6;
const STEEP: f64 = 0.2;
/// The nearest it lands to its caller.
const NEAREST: f64 = 6.5;
/// What it takes of a commander to be in one as it is destroyed, and the least it leaves them.
const THROWN: f64 = 45.;
const LEFT: f64 = 15.;
/// Seconds a wreck lies.
const BURNS: f64 = 22.;
/// The controls of one with nobody at the wheel.
const PARKED: Controls = Controls { throttle: 0., steer: 0., brake: true };

/// One on its way down.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Fall {
    arms: Arms,
    by: usize,
    rank: u32,
    at: [f64; 3],
    yaw: f64,
    born: f64,
}

impl Fall {
    /// The hull it comes down as.
    pub(crate) fn hull(&self) -> Vehicle {
        Vehicle::new(0, self.arms.frame(), None, self.at, self.yaw)
    }
}

/// What a piece brings, if it is a vehicle.
pub(crate) const fn motor(piece: u32) -> Option<Arms> {
    match piece {
        PANTHER => Some(Arms::Roof),
        MEERKAT_AUTOCANNON => Some(Arms::Autocannon),
        MEERKAT_CANNON => Some(Arms::Cannon),
        MEERKAT_LAUNCHER => Some(Arms::Launcher),
        PANTHER_SUPPLY => Some(Arms::Rack),
        MASTIFF => Some(Arms::Machine),
        MASTIFF_AUTOCANNON => Some(Arms::Repeater),
        MASTIFF_CANNON => Some(Arms::Siege),
        MASTIFF_LAUNCHER => Some(Arms::Salvo),
        _ => None,
    }
}

impl Run {
    /// Where a vehicle thrown this far would stand: on open, level ground it can drive away from, walking the throw
    /// back toward its caller.
    pub(crate) fn level_ground(&self, arms: Arms, far: f64) -> Option<[f64; 2]> {
        let (me, land) = (self.player, self.land.as_ref()?);
        let [half, ..] = arms.frame().size();
        // Those on their way down, the armies' too, and those another commander threw sooner: the first keeps its
        // place, and whoever comes after looks for room beside it.
        let mine = self.support.flight;
        let others = self.squad.iter().flat_map(|squad| squad.commanders()).filter_map(|own| own.support.flight);
        let sooner = others.filter(|other| mine.is_none_or(|mine| other.age > mine.age));
        let hull =
            |other: &Flight| Some(Vehicle::new(0, motor(other.slot)?.frame(), None, [other.x, 0., other.z], other.yaw));
        let thrown = sooner.filter_map(|other| hull(&other));
        let mut coming: Vec<Vehicle> = self.works.falls.iter().map(Fall::hull).chain(thrown).collect();
        if let Some(Operation::Conquest(fight)) = self.operation.as_deref() {
            coming.extend(fight.coming(self));
        }
        let mut distance = far;
        while distance >= NEAREST {
            let (x, z) = (me.x + distance * libm::sin(me.yaw), me.z - distance * libm::cos(me.yaw));
            let near = (land.height(x, z) - me.motion.height).abs() < LEVEL && land.free(x, z, half);
            if near && land.ceiling(x, z, half, land.height(x, z)) == f64::INFINITY {
                let mut car = Vehicle::new(0, arms.frame(), None, [x, land.height(x, z), z], me.yaw);
                car.roam = Some(Roam::new(arms, self.seat));
                let ground = Ground::about(self, &car);
                // As it comes down, and once at rest: a hull settles up onto a low wall it came down across.
                let lands = ground.bump(&car, None).is_none();
                car.rest(&ground);
                let level = car.motion.pitch.abs() < STEEP && car.motion.roll.abs() < STEEP;
                let clear = !coming.iter().any(|other| car.crowds(other));
                let leaves = || car.frame.gets_away(self, [x, z], me.yaw);
                if lands && level && clear && ground.bump(&car, None).is_none() && leaves() {
                    return Some([x, z]);
                }
            }
            distance -= 0.25;
        }
        None
    }

    /// The beacon has locked: the frame leaves orbit.
    pub(crate) fn drop_vehicle(&mut self, arms: Arms, &Flight { slot, x, z, yaw, .. }: &Flight) {
        self.sound_at("dropCall", x, z);
        let (at, rank) = ([x, self.floor(x, z), z], self.support.calls.rank(slot));
        self.works.falls.push(Fall { arms, by: self.seat, rank, at, yaw, born: self.t });
        let words = match arms {
            Arms::Roof => "Panther coming down",
            Arms::Autocannon => "Meerkat Autocannon coming down",
            Arms::Cannon => "Meerkat Cannon coming down",
            Arms::Launcher => "Meerkat Launcher coming down",
            Arms::Rack => "Panther Supply coming down",
            Arms::Machine => "Mastiff coming down",
            Arms::Repeater => "Mastiff Autocannon coming down",
            Arms::Siege => "Mastiff Siege Gun coming down",
            Arms::Salvo => "Mastiff Grenadier coming down",
        };
        self.advise(words);
    }

    /// One tick of every called vehicle: those that land, those with nobody at the wheel, and those that are lost,
    /// which come down first if they were in the air.
    pub(crate) fn advance_motors(&mut self, dt: f64) {
        let now = self.t;
        while let Some(index) = self.works.falls.iter().position(|fall| now - fall.born >= LANDS) {
            let fall = self.works.falls.remove(index);
            self.lands(&fall);
        }
        let called: Vec<Vehicle> =
            self.vehicles.iter().filter(|car| car.roam.is_some() && !car.fielded).copied().collect();
        for car in called {
            if !car.alive() {
                if car.wrecked.is_some_and(|at| now - at > BURNS) {
                    self.vehicles.retain(|other| other.id != car.id);
                    self.burst([car.x, car.y + 0.8, car.z], "#8b8f96", 18, 3.);
                } else if car.roam.is_some_and(|roam| !roam.lies()) {
                    self.roams(car.id, PARKED, false, dt);
                }
                continue;
            }
            if car.hp <= 0. {
                self.lose_vehicle(&car);
                continue;
            }
            if !car.running && car.roam.is_some_and(|roam| roam.age() >= LEAVES) {
                self.sound_at("tankWake", car.x, car.z);
                if let Some(car) = self.car(car.id) {
                    car.running = true;
                }
            }
            let crew = self.gunners();
            let aboard = |drives: bool| {
                crew.iter().any(|(_, gunner)| {
                    gunner.car == car.id && if drives { gunner.chair.drives() } else { gunner.guns(&car) }
                })
            };
            if !aboard(true) {
                if self.drive_escort(&car, dt) {
                    // A solo pilot has already cycled the gun. The Panther still has a separate seat.
                    if car.frame != Frame::Panther {
                        continue;
                    }
                } else {
                    self.roams(car.id, PARKED, false, dt);
                }
            }
            if !aboard(false)
                && let Some(car) = self.car(car.id)
            {
                car.cycle(dt);
            }
        }
    }

    fn lands(&mut self, fall: &Fall) {
        let [x, y, z] = fall.at;
        self.n += 1;
        let mut car = Vehicle::new(self.n, fall.arms.frame(), None, fall.at, fall.yaw);
        let mut roam = Roam::new(fall.arms, fall.by);
        roam.rank = fall.rank;
        roam.sits(SITS);
        (car.roam, car.running) = (Some(roam), false);
        car.full *= at(HULL, fall.rank);
        car.hp = car.full;
        self.vehicles.push(car);
        self.sound_at("dropLand", x, z);
        self.burst([x, y + 0.3, z], "#d5a45f", 26, 8.);
        self.happened("landed", fall.at, [0., 1., 0.], "soil", 9.);
        self.works.noises.push((fall.at, 60.));
        self.runs_down(car);
        for seat in 0..self.seats() {
            self.as_commander(seat, |run| {
                let far = run.near(x, z);
                run.shake = max(run.shake, max(0., 0.4 * (1. - far / 30.)));
            });
        }
    }

    pub(crate) fn lose_vehicle(&mut self, car: &Vehicle) {
        let at = [car.x, car.y + 1.1, car.z];
        self.sound_at("wreck", at[0], at[2]);
        self.burst(at, "#ffb054", 26, 8.);
        let thrown = |run: &mut Self| {
            run.harm(Cause::Blast, at[0], at[2], min(THROWN, max(0., run.player.hp - LEFT)));
        };
        self.aboard(car.id, |run| {
            run.leave_gun();
            run.shake = max(run.shake, 0.6);
            thrown(run);
        });
        self.throw_out(car.id, thrown);
        let now = self.t;
        if let Some(car) = self.car(car.id) {
            (car.wrecked, car.running) = (Some(now), false);
            car.halt();
        }
    }

    pub(crate) fn write_falls(&self, out: &mut Writer<'_>) {
        if self.works.falls.is_empty() {
            return;
        }
        out.open("falls", "[");
        for fall in &self.works.falls {
            out.open("", "{");
            out.text("frame", fall.arms.frame().name());
            out.text("arms", fall.arms.name());
            if fall.arms == Arms::Rack {
                let all = f64::from(fall.arms.stock(fall.rank));
                out.list("supplies", &[all, all]);
            }
            for (key, value) in ["x", "y", "z"].into_iter().zip(fall.at) {
                out.number(key, value);
            }
            out.number("yaw", fall.yaw);
            out.number("at", fall.born);
            out.close("}");
        }
        out.close("]");
    }
}
