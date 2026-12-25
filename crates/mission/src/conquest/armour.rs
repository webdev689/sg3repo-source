//! The vehicles of a fight for ground, all of them on its lane. Whoever holds the post with the motor pool has a
//! Panther sent down beside it, and another a while after that one is lost. An army that has lost half of what it had
//! sends its Meerkat, once, from its own end. A vehicle nobody of the squad has the gun of finds its own way and its
//! own targets (`crew.rs`), and one that is destroyed costs its army more than a soldier does.

use super::crew::{Duty, Mark, OPEN, Shell};
use super::lane::Lane;
use super::{Conquest, Side, apart};
use crate::json::Writer;
use crate::maths::{hypot, max, min};
use crate::run::Run;
use crate::squad::Cause;
use crate::vehicle::driver::ELBOW;
use crate::vehicle::{Frame, Vehicle};
use alloc::vec::Vec;

/// How near the lane a post's motor pool can be, and how near a post a vehicle's driver makes for it, metres.
const POOL: f64 = 34.;
const SERVES: f64 = 44.;
/// Seconds until the pool sends its first Panther to a side that has just taken it, and until the next once one is
/// lost.
const FIRST: f64 = 12.;
const AGAIN: f64 = 75.;
/// What is left of an army when it sends its Meerkat, and how far from its end of the lane that comes down.
const HALF: f64 = 0.5;
const END: f64 = 9.;
/// How far from every other vehicle one comes down, metres, and how much further on it is tried until there is room.
const CLEAR: [f64; 2] = [9., 24.];
const ON: f64 = 8.;
/// What a vehicle that is lost costs its army, in soldiers.
const fn costs(frame: Frame) -> f64 {
    match frame {
        Frame::Panther => 5.,
        Frame::Meerkat => 12.,
    }
}
/// How fast each goes, metres a second: by itself, and with one of the squad at the gun.
const fn paces(frame: Frame) -> [f64; 2] {
    match frame {
        Frame::Panther => [9., 15.],
        Frame::Meerkat => [4.4, 7.],
    }
}
/// The share of that it goes backwards at.
const BACK: f64 = 0.55;
/// How far short of a post a driver stops, and how near another vehicle they go, metres.
const SHORT: f64 = 7.;
const DUEL: f64 = 28.;
/// Seconds a vehicle takes to come down, as in the chase (`dropFrame.ts` draws it), and until its engine turns.
const LANDS: f64 = 2.39;
const LEAVES: f64 = 0.85;
/// Seconds a wreck lies on the lane.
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
    /// How far along the lane it is.
    along: f64,
    pub(super) duty: Duty,
    pub(super) age: f64,
    pub(super) cool: f64,
    pub(super) looks: f64,
    pub(super) rounds: u32,
    pub(super) mark: Option<Mark>,
    pub(super) aim: [f64; 3],
    since: f64,
}

/// A vehicle on its way down.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Fall {
    frame: Frame,
    side: Side,
    along: f64,
    at: f64,
}

/// The post whose holder has Panthers sent down, where on the lane they land, who holds it and when the next comes.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Pool {
    post: usize,
    along: f64,
    side: Option<Side>,
    wait: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Armour {
    lane: Option<Lane>,
    /// How far along the lane each post is, if it is near enough to drive to.
    stops: Vec<Option<f64>>,
    pool: Option<Pool>,
    crews: Vec<Crew>,
    falls: Vec<Fall>,
    pub(super) shells: Vec<Shell>,
    /// Which army has sent its Meerkat.
    tanks: [bool; 2],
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
    /// The lane through some corners, and which of the posts by it has the motor pool: the one nearest its middle.
    pub(super) fn new(corners: &[[f64; 2]], posts: &[[f64; 2]], tanks: bool) -> Self {
        let lane = Lane::new(corners);
        let near: Vec<_> = posts.iter().map(|&at| lane.as_ref().map(|lane| lane.near(at))).collect();
        let stop = |near: &Option<[f64; 2]>, far: f64| near.filter(|near| near[1] < far).map(|near| near[0]);
        let middle = lane.as_ref().map_or(0., |lane| lane.long() / 2.);
        let pools = near.iter().enumerate().filter_map(|(post, near)| Some((post, stop(near, POOL)?)));
        let pool = pools.min_by(|a, b| (a.1 - middle).abs().total_cmp(&(b.1 - middle).abs()));
        Self {
            stops: near.iter().map(|near| stop(near, SERVES)).collect(),
            pool: pool.map(|(post, along)| Pool { post, along, side: None, wait: FIRST }),
            crews: Vec::new(),
            falls: Vec::new(),
            shells: Vec::new(),
            // On the first difficulty the other side has none to send.
            tanks: [lane.is_none(), lane.is_none() || !tanks],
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
            out.number("charge", crew.charge(car.frame));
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
            let Some(lane) = &self.lane else { break };
            let [x, z] = lane.at(fall.along);
            out.open("", "{");
            out.text("frame", fall.frame.name());
            out.text("side", fall.side.name());
            out.number("x", x);
            out.number("z", z);
            out.number("yaw", lane.heading(fall.along, fall.side.way()));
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
        let Some(lane) = self.armour.lane.take() else { return };
        self.send_vehicles(run, &lane, dt);
        self.land_vehicles(run, &lane);
        for at in 0..self.armour.crews.len() {
            let mut crew = self.armour.crews[at];
            self.drives_on(run, &lane, &mut crew, dt);
            self.armour.crews[at] = crew;
        }
        self.shells_land(run);
        self.bury(run);
        self.armour.lane = Some(lane);
    }

    /// Who is due a vehicle.
    fn send_vehicles(&mut self, run: &mut Run, lane: &Lane, dt: f64) {
        if self.won.is_some() || self.outcome.is_some() {
            return;
        }
        for side in Side::BOTH {
            let army = &self.armies[side as usize];
            if !self.armour.tanks[side as usize] && army.worn(HALF) {
                let tries = libm::floor(max(0., lane.long() * 0.5 - END) / ON) as u32;
                let from_end = (0..=tries).map(|n| END + ON * f64::from(n));
                let mut spots = from_end.map(|on| if side == Side::Ours { on } else { lane.long() - on });
                let Some(along) = spots.find(|&along| self.clear(run, lane, along, CLEAR[1])) else { continue };
                self.armour.tanks[side as usize] = true;
                self.call_down(run, lane, Fall { frame: Frame::Meerkat, side, along, at: run.t });
                run.cue(if side == Side::Ours { "signal" } else { "alarm" });
            }
        }
        let Some(mut pool) = self.armour.pool else { return };
        let holder = self.posts[pool.post].holder;
        if holder != pool.side {
            (pool.side, pool.wait) = (holder, FIRST);
        }
        if let Some(side) = pool.side {
            let one = |crew: &&Crew| {
                crew.side == side && run.vehicle(crew.id).is_some_and(|car| car.alive() && car.frame == Frame::Panther)
            };
            let has = self.armour.crews.iter().any(|crew| one(&crew))
                || self.armour.falls.iter().any(|fall| fall.side == side && fall.frame == Frame::Panther);
            let clear = self.clear(run, lane, pool.along, CLEAR[0]);
            pool.wait = if has { AGAIN } else { pool.wait - dt };
            if pool.wait <= 0. && clear {
                self.call_down(run, lane, Fall { frame: Frame::Panther, side, along: pool.along, at: run.t });
            }
        }
        self.armour.pool = Some(pool);
    }

    /// Whether no other vehicle is or comes down this near a place on the lane.
    fn clear(&self, run: &Run, lane: &Lane, along: f64, near: f64) -> bool {
        let falls = self.armour.falls.iter().map(|fall| lane.at(fall.along));
        let mut others = run.vehicles.iter().map(|car| [car.x, car.z]).chain(falls);
        others.all(|other| apart(other, lane.at(along)) > near)
    }

    fn call_down(&mut self, run: &mut Run, lane: &Lane, fall: Fall) {
        let [x, z] = lane.at(fall.along);
        run.sound_at("dropCall", x, z);
        self.armour.falls.push(fall);
    }

    fn land_vehicles(&mut self, run: &mut Run, lane: &Lane) {
        let now = run.t;
        while let Some(at) = self.armour.falls.iter().position(|fall| now - fall.at >= LANDS) {
            let Fall { frame, side, along, .. } = self.armour.falls.remove(at);
            let [x, z] = lane.at(along);
            run.n += 1;
            let colours = Some(self.colours[side as usize]);
            let mut car = Vehicle::new(run.n, frame, colours, [x, run.floor(x, z), z], lane.heading(along, side.way()));
            (car.running, car.hostile) = (false, side == Side::Theirs);
            run.vehicles.push(car);
            run.sound_at("dropLand", x, z);
            run.burst([x, car.y + 0.3, z], "#d5a45f", 26, 8.);
            self.armour.crews.push(Crew {
                id: car.id,
                side,
                along,
                duty: Duty::Hold,
                age: 0.,
                cool: 1.5,
                looks: 0.,
                rounds: 0,
                mark: None,
                aim: car.point([0., 2.4, -40.]),
                since: now,
            });
            self.clear_way(run, &car, side);
        }
    }

    /// One vehicle's tick: where it goes, whoever is in its way, and its gun.
    fn drives_on(&mut self, run: &mut Run, lane: &Lane, crew: &mut Crew, dt: f64) {
        let Some(mut car) = run.vehicle(crew.id).copied() else { return };
        if !car.alive() {
            return;
        }
        if !car.running && run.t - crew.since >= LEAVES {
            car.running = true;
            run.sound_at("tankWake", car.x, car.z);
        }
        let manned = run.gunners().into_iter().find(|(_, gunner)| gunner.car == crew.id);
        let pace = match manned {
            _ if !car.running || self.outcome.is_some() => 0.,
            Some((_, gunner)) => paces(car.frame)[1] * gunner.pedal * if gunner.pedal < 0. { BACK } else { 1. },
            None => self.wants(run, crew, &car),
        };
        let room = self.room(run, crew.side, &car, pace);
        let ground = |x: f64, z: f64| run.floor(x, z);
        crew.along = lane.drive(&mut car, (crew.along, crew.side.way()), pace, room, &ground, dt);
        if let Some(held) = run.car(crew.id) {
            *held = car;
        }
        self.clear_way(run, &car, crew.side);
        if manned.is_none() && car.running && self.outcome.is_none() {
            self.crew_fires(run, crew, dt);
        }
        let now = run.t;
        let Some(car) = run.car(crew.id) else { return };
        let since = car.turret.fired.map_or(f64::INFINITY, |at| now - at);
        let opened = car.frame == Frame::Meerkat && since < OPEN;
        car.plate = if car.frame == Frame::Meerkat && !opened { SHUT } else { 1. };
        if manned.is_some() {
            // What the gunner's own trigger does to its breech.
            (crew.mark, crew.rounds, crew.cool) = (None, 0, 1.);
            (crew.duty, crew.age) = if opened { (Duty::Open, since) } else { (Duty::Hold, 0.) };
        }
    }

    /// How fast a driver goes with nobody of the squad to tell them: on to the nearest post by the lane that is not
    /// safely their side's, and no nearer to another vehicle than they fight it from. A tank stands to fire.
    fn wants(&self, run: &Run, crew: &Crew, car: &Vehicle) -> f64 {
        let duels = match crew.mark {
            Some(Mark::Hull(id)) => {
                run.vehicle(id).is_some_and(|other| apart([other.x, other.z], [car.x, car.z]) < DUEL)
            }
            _ => false,
        };
        if duels || car.frame == Frame::Meerkat && matches!(crew.duty, Duty::Warn | Duty::Open) {
            return 0.;
        }
        let open = self.posts.iter().zip(&self.armour.stops).filter(|(post, _)| {
            post.holder != Some(crew.side) || post.slips() || post.near[crew.side.other() as usize] > 0.
        });
        let stops = open.filter_map(|(_, stop)| *stop);
        let Some(stop) = stops.min_by(|a, b| (a - crew.along).abs().total_cmp(&(b - crew.along).abs())) else {
            return 0.;
        };
        let left = (stop - crew.along) * crew.side.way();
        let pace = paces(car.frame)[0];
        if left.abs() < SHORT { 0. } else { min(pace, (left.abs() - SHORT) * 0.8 + 0.6) * left.signum() }
    }

    /// How far a vehicle can go the way it means to before it is on somebody it should not be: another vehicle, a
    /// wreck, or for the squad's side one of the squad.
    fn room(&self, run: &Run, side: Side, car: &Vehicle, pace: f64) -> f64 {
        let goes = if pace < 0. { -1. } else { 1. };
        let [half, _, long] = car.frame.size();
        let ahead = |at: [f64; 2], wide: f64, deep: f64| {
            let [across, ahead] = car.local(at[0], at[1]);
            let far = ahead * goes;
            if across.abs() < half + wide && far > 0. { max(0., far - long - deep) } else { f64::INFINITY }
        };
        let cars = run.vehicles.iter().filter(|other| other.id != car.id);
        let cars = cars.map(|other| ahead([other.x, other.z], other.frame.size()[2], other.frame.size()[2] + 1.2));
        let squad = run.soldiers().into_iter().filter(|_| side == Side::Ours).filter(|&(at, _)| {
            // Nobody at a gun is under anybody's wheels.
            at[0] != f64::MAX && !run.vehicles.iter().any(|car| apart(at, [car.x, car.z]) < 0.9)
        });
        cars.chain(squad.map(|(at, _)| ahead(at, 0.5, 1.4))).fold(f64::INFINITY, min)
    }

    /// Whoever is on foot where a hull is now goes to the side of it. At speed it runs the other army down.
    fn clear_way(&mut self, run: &mut Run, car: &Vehicle, side: Side) {
        let fast = car.motion.speed.abs() > RUNS_DOWN;
        let under: Vec<_> = {
            let foes = self.soldiers(run, side.other()).filter(|foe| fast && car.covers(foe.x, foe.z, 0.1));
            foes.map(|foe| (foe.id, [foe.x, foe.lift + 1., foe.z])).collect()
        };
        let driver = run.gunners().into_iter().find(|(_, gunner)| gunner.car == car.id);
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
        let aside = |x: f64, z: f64| car.aside(&land, x, z);
        let on_foot = self.friends.iter_mut().chain(&mut run.host);
        for foe in on_foot.filter(|foe| foe.hp > 0. && foe.t >= 0. && car.covers(foe.x, foe.z, ELBOW - 0.05)) {
            if let Some([x, z]) = aside(foe.x, foe.z) {
                (foe.x, foe.z, foe.lift) = (x, z, land.height(x, z));
            }
        }
        let pushed = run.push_squad(car, aside);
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
        let Some(land) = &run.land else { return };
        for foe in self.friends.iter_mut().filter(|foe| foe.hp > 0. && foe.t >= 0.) {
            if car.covers(foe.x, foe.z, ELBOW - 0.05)
                && let Some([x, z]) = car.aside(land, foe.x, foe.z)
            {
                (foe.x, foe.z, foe.lift) = (x, z, land.height(x, z));
            }
        }
    }

    /// Whatever has lost its hull since is a wreck, and an old wreck is gone.
    fn bury(&mut self, run: &mut Run) {
        let now = run.t;
        for crew in self.armour.crews.clone() {
            let Some(car) = run.car(crew.id) else { continue };
            if car.hp > 0. || !car.alive() {
                continue;
            }
            (car.wrecked, car.running) = (Some(now), false);
            let (at, frame) = ([car.x, car.y + 1.1, car.z], car.frame);
            run.sound_at("wreck", at[0], at[2]);
            run.burst(at, "#ffb054", 26, 8.);
            if self.won.is_none() {
                let army = &mut self.armies[crew.side as usize];
                army.strength = max(0., army.strength - costs(frame));
            }
            for (seat, _) in run.gunners().into_iter().filter(|(_, gunner)| gunner.car == crew.id) {
                run.as_commander(seat, |run| {
                    run.leave_gun();
                    run.shake = max(run.shake, 0.6);
                    run.harm(Cause::Crash, at[0], at[2], min(THROWN, max(0., run.player.hp - LEFT)));
                });
            }
        }
        let gone = |car: &Vehicle| car.wrecked.is_some_and(|at| now - at > BURNS);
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
        let near = run.vehicles.iter().filter(|car| run.could_man(car));
        near.min_by(|a, b| a.gap(me[0], me[1]).total_cmp(&b.gap(me[0], me[1]))).map(|car| car.id)
    }

    /// Whether a place is clear of every hull, for a soldier on his way.
    pub(super) fn off_hulls(run: &Run, [x, z]: [f64; 2]) -> bool {
        run.vehicles.iter().all(|car| hypot(&[car.x - x, car.z - z]) > 5. || !car.covers(x, z, ELBOW))
    }
}

#[cfg(test)]
#[path = "armour_tests.rs"]
mod tests;
