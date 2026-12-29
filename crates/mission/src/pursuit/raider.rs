//! Whoever gives chase: where each keeps on the road behind, and how it fights. Every attack shows itself first. A
//! scout car's gun glows before a burst, and enough hits put its gunner off. A tank lays its cannon in plain sight:
//! hits on the turret spoil the shot, and the breech stands open after each one, which is when its armour lets rounds
//! through.

mod ballistics;
mod driving;
#[cfg(test)]
mod tests;

use super::{LOW_BLOW, Pursuit, RUNNING_GEAR, Shell, away};
use crate::json::Writer;
use crate::maths::{max, unit};
use crate::run::Run;
use crate::vehicle::{Contact, Frame, Vehicle};

/// A scout car's burst: the warning, the rounds, the seconds between them, and what one takes.
const WARN: f64 = 0.95;
const BURST: u32 = 6;
const BEAT: f64 = 0.14;
const SCRATCH: f64 = 1.6;
const REST: f64 = 2.3;
/// What puts its gunner off during the warning.
const FLINCH: f64 = 25.;
/// Bursts before it tries to run the player off the road, how long it tries, and what the knock takes from each.
const PATIENCE: u32 = 2;
pub(super) const RAM: f64 = 9.;
const KNOCK: f64 = 9.;
const KNOCKED: f64 = 14.;

/// A tank's shot: the warning, the shell's speed, what it takes, and how long the breech stands open after it.
const LAY: f64 = 1.7;
const FLIGHT: f64 = 120.;
pub(super) const SHELL: f64 = 9.;
const OPEN: f64 = 2.6;
const RELOAD: f64 = 1.8;
/// The hits on its turret that spoil a shot, and the longer opening that follows.
const SPOIL: f64 = 34.;
const REELING: f64 = 3.6;
/// The share of a round that a tank's closed armour lets through.
const ARMOUR: f64 = 0.25;
/// Below these shares of its hull it presses closer and shoots sooner. How far back it keeps in each.
const PHASES: [f64; 2] = [0.66, 0.33];
const TAIL: [f64; 3] = [21.4, 17.4, 13.4];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Duty {
    /// Coming up the road.
    Close,
    /// In its place, waiting its turn.
    Hold,
    /// The warning before a shot.
    Warn,
    Fire,
    /// A tank's breech is open.
    Open,
    Ram,
    Down,
}

impl Duty {
    const fn name(self) -> &'static str {
        match self {
            Self::Close => "close",
            Self::Hold => "hold",
            Self::Warn => "warn",
            Self::Fire => "fire",
            Self::Open => "open",
            Self::Ram => "ram",
            Self::Down => "down",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Raider {
    pub id: u32,
    frame: Frame,
    pub duty: Duty,
    pub age: f64,
    /// Metres back that it keeps, and to the right of the middle of the road.
    back: f64,
    lane: f64,
    /// Distance from the gate to the junction of the current feeder, if any.
    spur: Option<f64>,
    /// Hits on each side, and which side has lost a wheel.
    tyres: [f64; 2],
    wheel: f64,
    /// Ground position committed to in the last part of a tank warning.
    lock: Option<[f64; 3]>,
    cool: f64,
    rounds: u32,
    bursts: u32,
    taken: f64,
    phase: usize,
    /// Its open breech has been called out.
    called: bool,
    /// Where its last round went.
    tracer: Option<[f64; 3]>,
}

impl Raider {
    pub(super) fn new(id: u32, frame: Frame, lane: f64) -> Self {
        let back = match frame {
            Frame::Panther => 17. + f64::from(id % 3) * 4.5,
            Frame::Meerkat | Frame::Mastiff => TAIL[0],
        };
        Self {
            id,
            frame,
            duty: Duty::Close,
            age: 0.,
            back,
            lane,
            spur: None,
            tyres: [0.; 2],
            wheel: 0.,
            lock: None,
            cool: 0.4 + f64::from(id % 3) * 0.7,
            rounds: 0,
            bursts: 0,
            taken: 0.,
            phase: 0,
            called: false,
            tracer: None,
        }
    }

    pub(super) fn turn(&mut self, duty: Duty) {
        self.duty = duty;
        self.lock = None;
        self.age = 0.;
        self.taken = 0.;
    }

    /// A tank's breech is open and nobody has called it out yet. Asking counts as calling it.
    pub(crate) fn first_opening(&mut self) -> bool {
        self.duty == Duty::Open && !core::mem::replace(&mut self.called, true)
    }

    fn warning(&self) -> f64 {
        match self.frame {
            Frame::Panther => WARN,
            Frame::Meerkat | Frame::Mastiff => LAY - 0.2 * self.phase as f64,
        }
    }

    /// How much of a round gets through where it struck, and whether it put the shot off.
    pub(super) fn struck(&mut self, car: &Vehicle, contact: Contact) -> (f64, bool) {
        let share = match self.frame {
            Frame::Panther if contact.high < RUNNING_GEAR => LOW_BLOW,
            Frame::Panther => 1.,
            // The open breech vents the hull. A hit directly on the marked gun housing bites deeper.
            Frame::Meerkat if self.duty == Duty::Open && contact.high > car.frame.size()[1] => 1.25,
            Frame::Meerkat if self.duty == Duty::Open => 1.,
            Frame::Meerkat | Frame::Mastiff => ARMOUR,
        };
        if self.duty != Duty::Warn {
            return (share, false);
        }
        let on_gun = self.frame == Frame::Panther || contact.high > car.frame.size()[1] - 0.12;
        if on_gun {
            self.taken += super::ROUND;
        }
        let limit = if self.frame == Frame::Panther { FLINCH } else { SPOIL };
        if self.taken < limit {
            return (share, false);
        }
        if self.frame == Frame::Meerkat {
            self.turn(Duty::Open);
            self.cool = REELING;
        } else {
            self.turn(Duty::Hold);
            self.cool = REST * 0.8;
        }
        (share, true)
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.open("", "{");
        out.whole("id", self.id);
        out.text("duty", self.duty.name());
        out.number("age", self.age);
        out.number("cool", self.cool);
        out.number("charge", if self.duty == Duty::Warn { unit(self.age / self.warning()) } else { 0. });
        out.number("taken", self.taken);
        out.whole("bursts", self.bursts);
        if self.wheel != 0. {
            out.number("wheel", self.wheel);
        }
        out.unseen(|out| {
            out.number("back", self.back);
            out.number("lane", self.lane);
            out.list("tyres", &self.tyres);
            if let Some(distance) = self.spur {
                out.number("spur", distance);
            }
            if let Some(mark) = self.lock {
                out.list("lock", &mark);
            }
            out.flag("called", self.called);
        });
        if let Some(at) = self.tracer {
            out.open("tracer", "[");
            for value in at {
                out.number("", value);
            }
            out.close("]");
        }
        out.close("}");
    }
}

impl Run {
    /// Everyone giving chase drives and fights for a tick.
    pub(super) fn press(&mut self, chase: &mut Pursuit, dt: f64) {
        let mut raiders = core::mem::take(&mut chase.raiders);
        // No more than two lay a gun on the player at once, and one beside a tank or in the story.
        let tank = raiders.iter().any(|one| one.frame == Frame::Meerkat && one.duty != Duty::Down);
        let most = if self.options.story || tank { 1 } else { 2 };
        let mut laying = raiders.iter().filter(|one| matches!(one.duty, Duty::Warn | Duty::Fire)).count();
        for raider in &mut raiders {
            let was = raider.duty;
            self.give_chase(chase, raider, dt);
            if !self.dead {
                self.fight_on(chase, raider, [laying < most, tank], dt);
            }
            if was != Duty::Warn && raider.duty == Duty::Warn {
                laying += 1;
            }
        }
        chase.raiders = raiders;
        for i in 0..chase.raiders.len() {
            let raider = &chase.raiders[i];
            if raider.wheel != 0. && raider.duty != Duty::Down && raider.age >= 1.1 {
                self.wreck(chase, raider.id);
            }
        }
    }

    fn fight_on(&mut self, chase: &mut Pursuit, raider: &mut Raider, [turn, beside]: [bool; 2], dt: f64) {
        raider.age += dt;
        raider.cool = max(0., raider.cool - dt);
        let Some(ride) = self.vehicle(chase.ride).copied() else { return };
        let Some(car) = self.vehicles.iter_mut().find(|car| car.id == raider.id) else { return };
        if !car.alive() || !car.running {
            return;
        }
        let tank = raider.frame == Frame::Meerkat;
        if tank {
            raider.phase = PHASES.iter().filter(|&&share| car.hp <= car.full * share).count();
            raider.back = TAIL[raider.phase];
        }
        let heart = [ride.x, ride.y + 1.3, ride.z];
        car.cycle(dt);
        let mark = if tank { raider.lead(&ride, car.muzzle(), heart) } else { heart };
        let off = if raider.duty == Duty::Open { 0. } else { car.aim(mark, dt) };
        let (muzzle, id, z) = (car.muzzle(), car.id, car.z);
        let gap = z - ride.z;
        match raider.duty {
            Duty::Close if gap < raider.back + 9. || (tank && gap < 80.) => raider.turn(Duty::Hold),
            Duty::Hold if raider.cool <= 0. && gap < if tank { 92. } else { 62. } => {
                if !tank
                    && raider.spur.is_none()
                    && raider.bursts >= PATIENCE
                    && gap < 40.
                    && self.shoulder_free(chase.ride, raider)
                {
                    raider.bursts = 0;
                    raider.turn(Duty::Ram);
                    self.enemy_sound("raiderRev", muzzle[0], muzzle[2]);
                } else if turn && off < 0.12 {
                    raider.turn(Duty::Warn);
                    raider.rounds = 0;
                    self.enemy_sound(if tank { "tankLay" } else { "raiderLay" }, muzzle[0], muzzle[2]);
                }
            }
            Duty::Warn if raider.age >= raider.warning() => {
                raider.turn(Duty::Fire);
                if tank {
                    self.cannon(chase, raider);
                }
            }
            Duty::Fire if tank => {
                raider.turn(Duty::Open);
                raider.cool = OPEN;
            }
            Duty::Fire if raider.age >= f64::from(raider.rounds) * BEAT => {
                self.raider_round(chase, raider, muzzle, heart);
                if raider.rounds >= BURST {
                    raider.bursts += 1;
                    raider.turn(Duty::Hold);
                    // A scout car leaves a tank beside it most of the shooting.
                    raider.cool = (REST + 0.5 * f64::from(id % 3)) * if beside { 2. } else { 1. };
                }
            }
            Duty::Open if raider.cool <= 0. => {
                raider.turn(Duty::Hold);
                raider.cool = RELOAD - 0.35 * raider.phase as f64;
                self.enemy_sound("breechShut", muzzle[0], muzzle[2]);
            }
            Duty::Ram if raider.age > RAM => {
                raider.turn(Duty::Hold);
                raider.cool = REST;
            }
            _ => {}
        }
    }

    /// Nobody else is alongside on that side of the vehicle ridden.
    fn shoulder_free(&self, ride: u32, raider: &Raider) -> bool {
        let Some(mine) = self.vehicle(ride) else { return false };
        !self.vehicles.iter().any(|car| {
            let [side, ahead] = mine.local(car.x, car.z);
            car.id != ride && car.id != raider.id && car.alive() && ahead.abs() < 9. && side * raider.lane > 0.
        })
    }

    /// The tank giving chase, if one is.
    #[must_use]
    pub fn tank(&self) -> Option<&Vehicle> {
        let chase = self.pursuit.as_ref()?;
        let tank = chase.raiders.iter().find(|raider| raider.frame == Frame::Meerkat)?;
        self.vehicle(tank.id)
    }
}
