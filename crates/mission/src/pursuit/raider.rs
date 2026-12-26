//! Whoever gives chase: where each keeps on the road behind, and how it fights. Every attack shows itself first. A
//! scout car's gun glows before a burst, and enough hits put its gunner off. A tank lays its cannon in plain sight:
//! hits on the turret spoil the shot, and the breech stands open after each one, which is when its armour lets rounds
//! through.

use super::{LOW_BLOW, Pursuit, RUNNING_GEAR, Shell, away};
use crate::json::Writer;
use crate::maths::{clamp, max, min, unit};
use crate::run::Run;
use crate::vehicle::road::Road;
use crate::vehicle::{Contact, Frame, Vehicle};
use alloc::vec::Vec;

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

/// The lane nearest the one wanted that passes whatever stands or drives in it. A wreck is seen from far enough off to
/// steer round at speed. The metres a second to ease off by come with it, for whoever is on another's bumper.
fn way_round(others: &[Vehicle], road: Road, [x, z]: [f64; 2], wide: f64, wanted: f64) -> [f64; 2] {
    let edge = road.half - 1.2;
    let (mut lane, mut eases) = (wanted, 0.);
    for car in others {
        let apart = wide + car.frame.size()[0] + 0.4;
        let (ahead, theirs) = (z - car.z, car.x - road.x(car.z));
        if car.alive() && (0.5..7.5).contains(&ahead) && (x - road.x(z) - theirs).abs() < apart {
            eases = 5.;
        }
        let sight = if car.alive() { 8. } else { 36. };
        if !(-3.5..sight).contains(&ahead) || (theirs - lane).abs() >= apart {
            continue;
        }
        let side = if x - road.x(z) < theirs { -1. } else { 1. };
        lane = theirs + side * apart;
        if lane.abs() > edge {
            lane = theirs - side * apart;
        }
    }
    [lane, eases]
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
    }

    fn give_chase(&mut self, chase: &mut Pursuit, raider: &mut Raider, dt: f64) {
        let road = chase.road;
        let Some(ride) = self.vehicle(chase.ride).copied() else { return };
        let time = self.t;
        let others: Vec<Vehicle> =
            self.vehicles.iter().filter(|car| car.id != raider.id && car.id != chase.ride).copied().collect();
        let Some(car) = self.vehicles.iter_mut().find(|car| car.id == raider.id) else { return };
        if !car.alive() {
            Self::roll_out(car, road, dt);
            return;
        }
        if !car.running {
            return;
        }
        let gap = car.z - ride.z;
        let ramming = raider.duty == Duty::Ram;
        let across = ride.x - road.x(ride.z);
        let lane = if ramming {
            // Up beside, then across.
            let side = if raider.lane < 0. { -1. } else { 1. };
            across + side * if gap.abs() < 2.4 && raider.age > 0.8 { 1.5 } else { 3.7 }
        } else {
            raider.lane + 0.7 * libm::sin(time * 0.62 + f64::from(raider.id))
        };
        let back = if ramming { 0.4 } else { raider.back };
        let top = match raider.frame {
            Frame::Panther => 24.15,
            Frame::Meerkat | Frame::Mastiff => 11.2,
        };
        let [lane, eases] = way_round(&others, road, [car.x, car.z], car.frame.size()[0], lane);
        // Far back it gains faster than its engine could, to come from out of sight and still be in time.
        let gain = clamp((gap - 45.) * 0.5, 0., 27.) * dt;
        car.x += road.x(car.z - gain) - road.x(car.z);
        car.z -= gain;
        let gains = clamp((gap - back) * if ramming { 1.4 } else { 0.55 }, -7., 7.);
        let speed = clamp(ride.motion.speed + gains - eases, 2., top);
        let controls = road.follow(car, clamp(lane, -road.half + 1.2, road.half - 1.2), speed, top);
        car.drive(controls, &|_, z| road.y(z), dt);
        // Hulls scrape past each other: none goes through one.
        let touches = car.way_out(&ride).is_some();
        for other in others.iter().chain([&ride]) {
            if let Some([x, z]) = car.way_out(other) {
                (car.x, car.z) = (car.x + x, car.z + z);
            }
        }
        if ramming && touches {
            let push = if ride.local(car.x, car.z)[0] < 0. { -1. } else { 1. };
            car.shove(-1.5, push * 5.2);
            car.hp = max(1., car.hp - KNOCKED);
            car.struck = Some(time);
            let from = [car.x, car.z];
            if let Some(mine) = self.car(chase.ride) {
                mine.shove(-0.8, -push * 4.4);
            }
            self.enemy_sound("ram", from[0], from[1]);
            self.shake = max(self.shake, 0.4);
            self.burst([from[0], ride.y + 0.8, from[1]], "#ffb45a", 14, 5.);
            self.batter(chase, from, KNOCK);
            raider.turn(Duty::Hold);
            raider.cool = REST;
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
        // The gun holds still through the last of a warning, and while the breech is open.
        let off = if raider.duty == Duty::Open { 0. } else { car.aim(heart, dt) };
        let (muzzle, id, z) = (car.muzzle(), car.id, car.z);
        let gap = z - ride.z;
        match raider.duty {
            Duty::Close if gap < raider.back + 9. => raider.turn(Duty::Hold),
            Duty::Hold if raider.cool <= 0. && gap < 62. => {
                if !tank && raider.bursts >= PATIENCE && gap < 40. && self.shoulder_free(chase.ride, raider) {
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
                    self.cannon(chase, raider, muzzle, heart);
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

    fn raider_round(&mut self, chase: &mut Pursuit, raider: &mut Raider, muzzle: [f64; 3], heart: [f64; 3]) {
        raider.rounds += 1;
        let now = self.t;
        if let Some(car) = self.car(raider.id) {
            car.turret.fired = Some(now);
        }
        let far = away(muzzle, heart);
        let chance = clamp(1.02 - far / 62., 0.3, 0.8);
        let (luck, across, up) = (self.random.draw(), self.random.draw() - 0.5, self.random.draw());
        let hit = luck < chance;
        let (sin, cos) = (libm::sin(self.player.yaw), libm::cos(self.player.yaw));
        // A miss cracks past over the roof; a hit sparks somewhere on the plate.
        let side = across * if hit { 1.7 } else { 5.6 };
        let high = if hit { up * 0.9 - 0.5 } else { 1.5 + up * 1.8 };
        let mark = [heart[0] + cos * side, heart[1] + high, heart[2] + sin * side];
        let past = if hit { 1. } else { 1.6 };
        raider.tracer = Some(core::array::from_fn(|i| muzzle[i] + (mark[i] - muzzle[i]) * past));
        self.enemy_sound("raiderShot", muzzle[0], muzzle[2]);
        if hit {
            self.burst(mark, "#ffc26a", 4, 2.6);
            self.batter(chase, [muzzle[0], muzzle[2]], SCRATCH);
        }
    }

    fn cannon(&mut self, chase: &mut Pursuit, raider: &mut Raider, muzzle: [f64; 3], heart: [f64; 3]) {
        let now = self.t;
        if let Some(car) = self.car(raider.id) {
            car.turret.fired = Some(now);
            car.shove(-1.2, 0.);
        }
        raider.bursts += 1;
        self.enemy_sound("cannon", muzzle[0], muzzle[2]);
        self.shake = max(self.shake, 0.12);
        let lands = now + max(0.12, away(muzzle, heart) / FLIGHT);
        chase.shells.push(Shell { from: muzzle, to: heart, born: now, lands, home: true });
    }

    /// The tank giving chase, if one is.
    #[must_use]
    pub fn tank(&self) -> Option<&Vehicle> {
        let chase = self.pursuit.as_ref()?;
        let tank = chase.raiders.iter().find(|raider| raider.frame == Frame::Meerkat)?;
        self.vehicle(tank.id)
    }

    /// A tank put off as it lays its gun fires all the same, and wide.
    pub(super) fn wild_shot(&mut self, chase: &mut Pursuit, from: [f64; 3], to: [f64; 3]) {
        let now = self.t;
        let side = if self.random.draw() < 0.5 { -1. } else { 1. };
        let to = [to[0] + side * 7.5, to[1] - 1.3, to[2] + 3.];
        chase.shells.push(Shell { from, to, born: now, lands: now + min(1., away(from, to) / FLIGHT), home: false });
    }
}
