//! On Hard and above each army may open with one Panther. Holding the motor pool replaces a lost Panther.
//! Each reserve brings one Mastiff and one Meerkat. Crews find their own route and targets, and a
//! destroyed vehicle costs its army more than a soldier does.

mod column;
mod deploy;
pub(crate) mod loadout;
mod pilot;
pub(crate) mod relief;
pub(crate) mod route;
#[cfg(feature = "operations")]
mod survey;

use self::pilot::Driver;
use super::crew::{Duty, Mark, OPEN, Shell};
use super::lane::Lane;
use super::{Conquest, Side, apart};
use crate::json::Writer;
use crate::land::Land;
use crate::maths::{angle, hypot, max, min};
use crate::parts::Enemy;
use crate::run::Run;
use crate::squad::Cause;
use crate::vehicle::arms::Arms;
use crate::vehicle::driver::ELBOW;
use crate::vehicle::roam::Roam;
use crate::vehicle::{Frame, Vehicle};
use alloc::vec::Vec;

/// The most a pool can stand off the deployment corridor, in metres.
const POOL: f64 = 34.;
/// Seconds until the pool sends its first Panther to a side that has just taken it, and until the next once one is
/// lost.
const FIRST: f64 = 12.;
const AGAIN: f64 = 75.;
/// What is left of an army when it sends its Meerkat, and how far from its end of the lane that comes down.
const HALF: f64 = 0.5;
const END: f64 = 9.;
/// The room a Panther and a Meerkat need to come down, metres.
const CLEAR: [f64; 2] = [9., 24.];
/// What a vehicle that is lost costs its army, in soldiers.
const fn costs(frame: Frame) -> f64 {
    match frame {
        Frame::Panther => 5.,
        Frame::Meerkat => 12.,
        Frame::Mastiff => 8.,
    }
}
/// Seconds a vehicle takes to come down, as in the chase (`dropFrame.ts` draws it), and until its engine turns.
const LANDS: f64 = 2.39;
const LEAVES: f64 = 0.85;
/// Seconds after a vehicle's last round until its crew gets out of it, and until it blows up.
const GETS_OUT: f64 = 1.5;
const BLOWS: f64 = 5.;
/// Seconds until a wreck is cleared.
const BURNS: f64 = 22.;
/// The share of a round a Meerkat's armour lets in while its breech is shut.
const SHUT: f64 = 0.25;
/// From how fast a vehicle runs down whoever it hits, metres a second, and what that takes of a soldier and of one of
/// the squad.
const RUNS_DOWN: f64 = 4.;
const CRUSHES: f64 = 9.;
const KNOCKS: f64 = 24.;
/// What it takes of a commander to be in a vehicle as it is destroyed, and the least it leaves them.
const THROWN: f64 = 45.;
const LEFT: f64 = 15.;

/// A vehicle's driver and gunner.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Crew {
    pub(super) id: u32,
    pub(super) side: Side,
    /// The crew keeps the same running gear as a called vehicle, but has no calling commander or ordnance slot.
    /// Walkers keep their gear on the hull for the single pilot to take over.
    gear: Option<Roam>,
    hull: f64,
    /// Last turret angle relative to the chassis, for the traverse motor.
    bearing: f64,
    driver: Driver,
    pub(super) duty: Duty,
    pub(super) age: f64,
    pub(super) cool: f64,
    pub(super) looks: f64,
    pub(super) rounds: u32,
    pub(super) mark: Option<Mark>,
    pub(super) aim: [f64; 3],
    since: f64,
    /// Since when it has had nothing left to fire, and whether they are out of it.
    empty: Option<f64>,
    out: bool,
    abandoned: Option<f64>,
    handoff: f64,
}

/// A vehicle on its way down.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Fall {
    arms: Arms,
    side: Side,
    spot: [f64; 2],
    yaw: f64,
    at: f64,
}

/// The post whose holder has Panthers sent down, who holds it and when the next comes.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Pool {
    post: usize,
    along: Option<f64>,
    side: Option<Side>,
    wait: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Armour {
    lane: Option<Lane>,
    column: alloc::boxed::Box<column::Column>,
    /// When to look again if a tank's landing area is blocked.
    retry: [f64; 2],
    /// Initial escort for each army. Only a secure garrison can dispatch it.
    escorts: [bool; 2],
    pool: Option<Pool>,
    pub(super) crews: Vec<Crew>,
    falls: Vec<Fall>,
    pub(super) shells: Vec<Shell>,
    /// Which army has sent its Meerkat.
    tanks: [bool; 2],
    walkers: [bool; 2],
    walker_retry: [f64; 2],
}

impl Side {
    /// The way along the lane it fights: it runs from the squad's end to the other.
    const fn way(self) -> f64 {
        match self {
            Self::Ours => 1.,
            Self::Theirs => -1.,
        }
    }
}

impl Armour {
    pub(super) fn motor_pool(&self) -> Option<usize> {
        self.pool.map(|pool| pool.post)
    }

    /// On broken ground without a surveyed corridor, search around the middle post instead.
    pub(super) fn new(corners: &[[f64; 2]], posts: &[[f64; 2]], tanks: bool) -> Self {
        let lane = Lane::new(corners);
        let preferred = lane.as_ref().and_then(|lane| {
            let candidates = posts.iter().enumerate().filter_map(|(index, &at)| {
                let [along, far] = lane.near(at);
                (far <= POOL).then_some((index, along))
            });
            let score = |along: f64| (along - lane.long() / 2.).abs();
            candidates.min_by(|a, b| score(a.1).total_cmp(&score(b.1)))
        });
        let (post, along) = preferred.map_or((posts.len() / 2, None), |(index, at)| (index, Some(at)));
        Self {
            column: alloc::boxed::Box::default(),
            retry: [0.; 2],
            escorts: [false; 2],
            pool: Some(Pool { post, along, side: None, wait: FIRST }),
            crews: Vec::new(),
            falls: Vec::new(),
            shells: Vec::new(),
            // On the first difficulty the other side has none to send.
            tanks: [false, !tanks],
            walkers: [false, !tanks],
            walker_retry: [0.; 2],
            lane,
        }
    }

    pub(super) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        out.open("armour", "{");
        match &self.pool {
            Some(pool) => {
                out.open("pool", "{");
                out.whole("post", pool.post as u32);
                out.number("wait", max(0., pool.wait));
                out.close("}");
            }
            None => out.null("pool"),
        }
        out.open("crews", "[");
        for crew in &self.crews {
            let Some(car) = run.vehicle(crew.id) else { continue };
            out.open("", "{");
            out.whole("id", crew.id);
            out.text("side", crew.side.name());
            out.text("duty", crew.duty.name());
            out.number("age", crew.age);
            if let Some(gear) = &crew.gear {
                gear.write("gear", car, crew.seats(run, car), car.racked().then(|| car.rounds()), out);
            }
            if crew.side == Side::Ours
                && car.alive()
                && let Some(stop) = crew.driver.destination(car)
            {
                out.list("support", &stop);
            }
            match crew.driver.post {
                Some(post) => out.whole("post", post as u32),
                None => out.null("post"),
            }
            out.number("charge", crew.charge(car.fitted()));
            out.list("tracer", &car.turret.mark);
            match run.gunners_pad(crew.id) {
                Some(pad) => out.whole("pad", pad),
                None => out.null("pad"),
            }
            out.close("}");
        }
        out.close("]");
        out.open("falls", "[");
        for fall in &self.falls {
            let [x, z] = fall.spot;
            out.open("", "{");
            out.text("frame", fall.arms.frame().name());
            out.text("arms", fall.arms.name());
            if fall.arms == Arms::Rack {
                out.list("supplies", &[f64::from(fall.arms.stock(1)); 2]);
            }
            out.text("side", fall.side.name());
            out.number("x", x);
            out.number("z", z);
            out.number("yaw", fall.yaw);
            out.number("at", fall.at);
            out.close("}");
        }
        out.close("]");
        out.open("shells", "[");
        for shell in &self.shells {
            shell.write(out);
        }
        out.close("]");
        out.close("}");
    }
}

impl Conquest {
    /// A tick of every vehicle on the field and on its way to it.
    pub(super) fn armour_acts(&mut self, run: &mut Run, dt: f64) {
        self.send_vehicles(run, dt);
        self.land_vehicles(run);
        for at in 0..self.armour.crews.len() {
            let mut crew = self.armour.crews[at];
            self.drives_on(run, &mut crew, dt);
            self.armour.crews[at] = crew;
        }
        self.shells_land(run);
        self.bury(run);
    }

    /// One vehicle's tick: where it goes, whoever is in its way, and its gun.
    fn drives_on(&mut self, run: &mut Run, crew: &mut Crew, dt: f64) {
        let Some(mut car) = run.vehicle(crew.id).copied() else { return };
        if !car.alive() {
            // Field vehicles skip the called-vehicle loop, so their wrecks settle here.
            if crew.gear.as_ref().or(car.roam.as_ref()).is_some_and(|gear| !gear.lies()) {
                run.roll_hull(car.id, pilot::PARK, false, dt, crew.gear.as_mut(), None);
            }
            return;
        }
        if car.hp <= 0. {
            return;
        }
        if car.hp < crew.hull
            && let Some(gear) = &mut crew.gear
        {
            gear.condition.shot(car.hit_from, car.frame, (crew.hull - car.hp) / car.full);
        }
        if !car.running && run.t - crew.since >= LEAVES {
            car.running = true;
            if let Some(held) = run.car(crew.id) {
                held.running = true;
            }
            run.sound_at("tankWake", car.x, car.z);
        }
        let aboard = run.gunners();
        let occupied = aboard.iter().any(|(_, seat)| seat.car == crew.id);
        let manned = aboard.into_iter().find(|(_, seat)| seat.car == crew.id && (!car.racked() || seat.chair.drives()));
        // Until the last passenger exits, a commandeered carrier uses its normal seat controls.
        if !occupied
            && car.racked()
            && crew.gear.is_none()
            && let Some(hull) = run.car(car.id)
        {
            crew.gear = hull.roam.take();
            car.roam = None;
        }
        self.relinquish(run, crew, &car, manned.is_some());
        crew.hull = car.hp;
        let dry = manned.is_none() && !car.racked() && car.rounds()[0] == 0;
        crew.empty = dry.then(|| crew.empty.unwrap_or(run.t));
        if let Some(since) = crew.empty {
            self.abandon(run, crew, &car, run.t - since);
        }
        let (controls, hand) = match manned {
            _ if !car.running || dry || self.outcome.is_some() || crew.abandoned.is_some() => (pilot::PARK, false),
            Some((_, gunner)) => {
                crew.driver = Driver::default();
                (gunner.controls, gunner.handbrake)
            }
            None if run.t < crew.handoff => (pilot::PARK, false),
            None => {
                let orders = self.driving_orders(run, crew, &car, dt);
                // The gun holds its mark between bursts. Use the middle of that pause
                // to cross exposed ground, leaving time to settle before the next warning.
                let sprint = car.frame == Frame::Mastiff
                    && !orders.brake
                    && (crew.mark.is_none() || crew.cool > 0.45 || crew.driver.evading(run.t));
                if sprint
                    && crew.driver.evading(run.t)
                    && let Some(gear) = run.car(car.id).and_then(|car| car.roam.as_mut())
                {
                    gear.ask_boost();
                }
                (orders, sprint)
            }
        };
        // A Mastiff's pilot has already stepped the hull and fired the arm through the normal seat controls.
        if manned.is_none() || crew.gear.is_some() {
            run.roll_hull(car.id, controls, hand, dt, crew.gear.as_mut(), self.road_blockage(run, car.id));
        }
        let Some(car) = run.vehicle(crew.id).copied() else { return };
        if car.hp <= 0. {
            return;
        }
        if let Some((seat, _)) = manned {
            run.as_commander(seat, |run| run.sit(&car));
        }
        if manned.is_none() || crew.gear.is_some() {
            self.clear_way(run, &car, crew.side);
            if !run.vehicle(car.id).is_some_and(Vehicle::intact) {
                return;
            }
        }
        let fights = manned.is_none()
            && crew.abandoned.is_none()
            && !dry
            && car.running
            && !car.racked()
            && self.outcome.is_none();
        if fights && self.crew_busy(car.id) {
            crew.turn(Duty::Hold);
            crew.mark = None;
            crew.cool = 1.5;
            if let Some(held) = run.car(car.id) {
                held.cycle(dt);
                if let Some(target) = self.special_aim(car.id) {
                    held.aim(target, dt);
                }
            }
        } else if fights && !crew.gear.is_some_and(|gear| gear.tumbles()) {
            self.crew_fires(run, crew, dt);
        }
        let now = run.t;
        let Some(car) = run.car(crew.id) else { return };
        let bearing = angle(car.turret.yaw - car.yaw);
        if let Some(gear) = &mut crew.gear {
            // The player's and the crew's trigger both run before this point in the tick. The
            // dedicated field cannon already applied its shove when it launched its shell.
            if car.turret.fired == Some(now) && matches!(car.fitted(), Arms::Autocannon | Arms::Launcher) {
                car.kick_on(car.fitted().gun().kick, Some(gear));
            }
            gear.traverse = angle(bearing - crew.bearing) / dt;
        }
        crew.bearing = bearing;
        let since = car.turret.fired.map_or(f64::INFINITY, |at| now - at);
        let opened = car.frame == Frame::Meerkat && since < OPEN;
        car.plate = if car.frame == Frame::Meerkat && !opened { SHUT } else { 1. };
        if manned.is_some() {
            // What the gunner's own trigger does to its breech.
            (crew.mark, crew.rounds, crew.cool) = (None, 0, 1.);
            (crew.duty, crew.age) = if opened { (Duty::Open, since) } else { (Duty::Hold, 0.) };
        }
    }

    /// A crew with nothing left to fire brakes, gets out beside its vehicle and blows it up.
    fn abandon(&mut self, run: &mut Run, crew: &mut Crew, car: &Vehicle, waited: f64) {
        if waited >= GETS_OUT && !crew.out {
            crew.out = true;
            let count = if car.frame == Frame::Mastiff { 1 } else { 2 };
            self.bail_out(run, crew.side, [car.x, car.z], count);
        }
        if waited >= BLOWS
            && let Some(car) = run.car(crew.id)
        {
            car.hp = 0.;
        }
    }

    /// A run for the hatch brakes the hull. A crew can refuse the exit if every door opens onto a wall or a drop.
    pub(super) fn dismount(&self, run: &mut Run) {
        let Some(gunner) = run.gunner else { return };
        let Some(car) = run.vehicle(gunner.car) else { return };
        if !self.can_board(car) {
            return run.advise("Slow down first");
        }
        let Some(exit) = run.exit_from(car, gunner.chair, Some(self)) else {
            return run.advise("Exit blocked");
        };
        run.leave_at(Some(exit));
    }

    pub(crate) fn rolling(&self, id: u32) -> bool {
        self.armour.crews.iter().any(|crew| crew.id == id && crew.gear.is_some_and(|gear| gear.tumbles()))
    }

    /// Whether a crew with nothing left to fire is leaving this vehicle to blow up.
    pub(crate) fn left(&self, id: u32) -> bool {
        self.armour.crews.iter().any(|crew| crew.id == id && crew.empty.is_some())
    }

    pub(crate) fn supply_stop(&self, car: &Vehicle) -> bool {
        self.delivery_to(car.id).is_none() && !self.deserted(car.id) && self.can_board(car)
    }

    fn can_board(&self, car: &Vehicle) -> bool {
        let ready = |crew: &Crew| crew.empty.is_none() && crew.gear.is_some_and(|gear| gear.settled(car, 3.));
        self.armour.crews.iter().any(|crew| crew.id == car.id && ready(crew))
    }

    /// Whoever is on foot where a hull is now goes to the side of it. At speed it runs the other army down.
    pub(super) fn clear_way(&mut self, run: &mut Run, car: &Vehicle, side: Side) {
        let fast = hypot(&[car.motion.speed, car.motion.slip]) > RUNS_DOWN;
        let under: Vec<_> = {
            let foes = self
                .soldiers(run, side.other())
                .filter(|foe| fast && (foe.lift - car.y).abs() < 1.6 && car.covers(foe.x, foe.z, 0.1));
            foes.map(|foe| (foe.id, [foe.x, foe.lift + 1., foe.z])).collect()
        };
        let driver = run.gunners().into_iter().find(|(_, gunner)| gunner.car == car.id);
        if self.theater.enabled {
            // Even a slow tick must clear contacts when a hull moves away.
            run.runs_down_lattice(*car);
        }
        for (id, at) in under {
            match driver.filter(|_| side == Side::Ours) {
                Some((seat, _)) => run.as_commander(seat, |run| {
                    if let Some(index) = run.host.iter().position(|foe| foe.id == id) {
                        run.splash_soldier(index, 3., CRUSHES, crate::casualty::Blast::Local);
                    }
                }),
                None => self.cut_down(run, side, id, CRUSHES, at),
            }
        }
        let Some(land) = run.land.take() else { return };
        let host = run.host.iter_mut().filter(|foe| !self.theater.enabled || foe.march.is_some());
        shove(car, &land, self.friends.iter_mut().chain(host));
        let pushed = run.push_squad(car, |x, z| car.aside(&land, x, z));
        run.land = Some(land);
        if fast && side == Side::Theirs {
            for slot in pushed {
                run.stand_in(slot);
                run.harm(Cause::Crash, car.x, car.z, KNOCKS);
                run.stand_back();
            }
        }
    }

    /// The squad's own army steps out of the way of a vehicle a commander called down.
    pub(crate) fn gives_way(&mut self, run: &Run, car: &Vehicle) {
        if let Some(land) = &run.land {
            shove(car, land, self.friends.iter_mut());
        }
    }

    /// A field crew can be keeping the running gear separately while the chassis stays in the world.
    pub(crate) fn crew_gear(&self, id: u32) -> Option<&Roam> {
        self.armour.crews.iter().find(|crew| crew.id == id)?.gear.as_ref()
    }

    pub(crate) fn crew_gear_mut(&mut self, id: u32) -> Option<&mut Roam> {
        self.armour.crews.iter_mut().find(|crew| crew.id == id)?.gear.as_mut()
    }

    /// Field repairs restore the drive train as well as the hull. A pilot keeps the same
    /// breech, magazine, weapon temperature and directional wear on any untouched gear.
    pub(super) fn mend_hull(&mut self, run: &mut Run, id: u32) {
        let Some(car) = run.car(id) else { return };
        car.hp = min(car.full, car.hp + car.full * 0.46);
        if let Some(crew) = self.armour.crews.iter_mut().find(|crew| crew.id == id) {
            crew.hull = car.hp;
            if let Some(gear) = crew.gear.as_mut().or(car.roam.as_mut()) {
                gear.condition.sides = [0.; 4];
            }
        }
    }

    /// Whatever has lost its hull since is a wreck, and an old wreck is gone.
    fn bury(&mut self, run: &mut Run) {
        let now = run.t;
        for index in 0..self.armour.crews.len() {
            let crew = self.armour.crews[index];
            let Some(car) = run.car(crew.id) else { continue };
            if car.hp > 0. || !car.alive() {
                continue;
            }
            (car.wrecked, car.running) = (Some(now), false);
            car.halt();
            let (at, frame) = ([car.x, car.y + 1.1, car.z], car.frame);
            self.wreck_smoke(crew.id, crew.side, [car.x, car.y, car.z]);
            run.sound_at("wreck", at[0], at[2]);
            run.burst(at, "#ffb054", 26, 8.);
            if self.won.is_none() {
                let army = &mut self.armies[crew.side as usize];
                army.strength = max(0., army.strength - costs(frame));
            }
            if self.theater.enabled {
                run.throw_out(crew.id, |run| {
                    run.harm(Cause::Crash, at[0], at[2], min(THROWN, max(0., run.player.hp - LEFT)));
                });
            }
            for (seat, _) in run.gunners().into_iter().filter(|(_, gunner)| gunner.car == crew.id) {
                run.as_commander(seat, |run| {
                    run.leave_gun();
                    run.shake = max(run.shake, 0.6);
                    run.harm(Cause::Crash, at[0], at[2], min(THROWN, max(0., run.player.hp - LEFT)));
                });
            }
        }
        let gone = |car: &Vehicle| car.fielded && car.wrecked.is_some_and(|at| now - at > BURNS);
        for index in (0..run.vehicles.len()).rev() {
            if gone(&run.vehicles[index]) {
                let car = run.vehicles.remove(index);
                run.burst([car.x, car.y + 0.8, car.z], "#8b8f96", 18, 3.);
            }
        }
        let cars = &run.vehicles;
        self.armour.crews.retain(|crew| cars.iter().any(|car| car.id == crew.id));
    }

    /// The crews of a beaten army blow up what they leave behind.
    pub(super) fn scuttle(&mut self, run: &mut Run, side: Side) {
        for crew in self.armour.crews.iter().filter(|crew| crew.side == side) {
            if let Some(car) = run.car(crew.id) {
                car.hp = 0.;
            }
        }
        self.armour.falls.retain(|fall| fall.side != side);
    }

    /// The vehicle whose gun the player could take from where they stand.
    pub(super) fn mount(&self, run: &Run) -> Option<u32> {
        let me = [run.player.x, run.player.z];
        let near = run.vehicles.iter().filter(|car| self.available_to_command(run, car));
        near.min_by(|a, b| a.gap(me[0], me[1]).total_cmp(&b.gap(me[0], me[1]))).map(|car| car.id)
    }

    /// Whether a place is clear of every hull, for a soldier on his way.
    pub(crate) fn off_hulls(run: &Run, [x, z]: [f64; 2]) -> bool {
        let clear = |car: &Vehicle| {
            hypot(&[car.x - x, car.z - z]) > 5. || !car.covers(x, z, ELBOW) || !car.meets([x, z], run.floor(x, z))
        };
        run.vehicles.iter().all(clear)
    }
}

/// The soldiers a hull is on go to the side of it, each on their own floor.
fn shove<'a>(car: &Vehicle, land: &Land, soldiers: impl Iterator<Item = &'a mut Enemy>) {
    for foe in soldiers.filter(|foe| foe.hp > 0. && foe.t >= 0.) {
        if car.covers(foe.x, foe.z, ELBOW - 0.05)
            && car.meets([foe.x, foe.z], foe.lift)
            && let Some([x, z]) = car.aside(land, foe.x, foe.z)
        {
            (foe.x, foe.z, foe.lift) = (x, z, land.floor_by(x, z, foe.lift));
        }
    }
}

#[cfg(test)]
#[path = "armour_tests.rs"]
mod tests;

#[cfg(test)]
mod armament_tests;
