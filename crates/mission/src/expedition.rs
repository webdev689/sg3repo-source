//! The Last Shift. The assignment determines entry, circuit work and how the Company sends the roll.
//! The recorder beyond the roll opens a weapon case. A latch on the inside opens a short way home and a cache.
//! The squad can leave either alone. All of this runs once per tick in the mission, wherever it is played from.

mod contract;
mod encounters;
mod incident;
mod returning;
use incident::{Incident, Job};

use crate::destruction::field::Kind as Solid;
use crate::extraction::{CIRCLE, Phase as Exit, Transmitter};
use crate::json::Writer;
use crate::land::Land;
use crate::maths::Random;
use crate::operation::{Hands, Outcome, write_moment, write_outcome};
use crate::run::Run;
use crate::spoils::{Finds, TAKES};
use crate::squad::SEATS;
use crate::whole::Reader;
use alloc::boxed::Box;
use alloc::collections::VecDeque;
use alloc::vec::Vec;
use encounters::{Breach, Room};

/// The form the mission's orders begin with.
pub const FORM: i32 = 4;
const REACH: f64 = 2.8;
/// Seconds the relay needs someone to hold its ground, and how near they stand, metres.
const CHARGE: f64 = 12.;
const BESIDE: f64 = 6.;
type Point = [f64; 2];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Use {
    Site(u8),
    Panel,
    Send,
    Relay,
    Roll,
    Box,
    Release,
    Call,
    Drain(usize),
    Take(usize),
}

impl Use {
    const fn seconds(self) -> f64 {
        match self {
            Self::Site(id) => contract::seconds(id),
            Self::Panel => 2.4,
            Self::Send => 1.6,
            Self::Relay => 1.4,
            Self::Roll => 2.5,
            Self::Box => 2.,
            Self::Release => 0.8,
            Self::Call => 1.,
            Self::Drain(_) => 6.,
            Self::Take(_) => TAKES,
        }
    }

    const fn name(self) -> &'static str {
        match self {
            Self::Site(_) => "site",
            Self::Panel => "panel",
            Self::Send => "send",
            Self::Relay => "relay",
            Self::Roll => "roll",
            Self::Box => "box",
            Self::Release => "release",
            Self::Call => "call",
            Self::Drain(_) => "drain",
            Self::Take(_) => "take",
        }
    }
}

/// One solid door which opens for good. Its centre is also where it is heard.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Door {
    at: Point,
    axis: usize,
    solid: usize,
}

impl Door {
    fn read(from: &mut Reader<'_>, land: &mut Land) -> Option<Self> {
        let [x, z] = point(from)?;
        let axis = usize::from(from.count(0, 1)?);
        let size = if axis == 1 { [6., 7.5, 0.65] } else { [0.65, 7.5, 6.] };
        let at = [x, land.height(x, z) + size[1] * 0.5, z];
        let solid = land.field.count();
        (land.free(x, z, 0.15) && land.field.register(at, size, 0., Solid::Bulkhead)).then_some(Self {
            at: [x, z],
            axis,
            solid,
        })
    }

    /// Whether the segment passes through this six-metre opening, even after the door is gone.
    fn between(self, from: Point, to: Point) -> bool {
        let near = from[self.axis] - self.at[self.axis];
        let far = to[self.axis] - self.at[self.axis];
        if near * far > 0. || near == far {
            return false;
        }
        let along = 1 - self.axis;
        (crate::maths::mix(from[along], to[along], near / (near - far)) - self.at[along]).abs() <= 3.
    }

    fn open(self, run: &mut Run) {
        if let Some(land) = &mut run.land {
            land.raze(self.solid);
        }
        run.sound_at("gate", self.at[0], self.at[1]);
    }
}

fn point(from: &mut Reader<'_>) -> Option<Point> {
    Some([from.metres()?, from.metres()?])
}

/// The one set of doors and clocks for every seat. Each pair of hands belongs to its own commander.
#[derive(Clone, Debug, PartialEq)]
pub struct Expedition {
    pub(crate) landing: [f64; 3],
    pub(crate) level: usize,
    pub(crate) exit: Transmitter,
    pub(crate) finds: Finds,
    pub(crate) outcome: Option<Outcome>,
    t: f64,
    relay: Point,
    roll: Point,
    recorder: Point,
    release: Point,
    doors: [Door; 3],
    // Keep contract and return state out of the space reserved for every operation.
    incident: Box<Incident>,
    charge: Option<f64>,
    powered: bool,
    shortcut: bool,
    pub(crate) hands: [Hands<Use>; SEATS],
    site: u16,
    guardian: u8,
    flank: Option<Point>,
    rooms: Vec<Room>,
    director: encounters::Director,
    random: Random,
    warning: Option<Breach>,
    waiting: VecDeque<(Point, encounters::Beat)>,
    quiet: f64,
    next: f64,
}

impl Expedition {
    /// Form, seed, arrival, level and site. The drop and its facing, transmitter, relay, roll, recorder and latch.
    /// Then three doors with their axes, room count, rooms with their roles, and the shared list of finds.
    /// Only the room's map determines the positions. All points are in millimetres.
    #[must_use]
    pub fn read(bytes: &[u8], land: &mut Land) -> Option<Self> {
        let mut from = Reader(bytes);
        if from.whole()? != FORM {
            return None;
        }
        let seed = from.whole()?.cast_unsigned();
        let mut random = Random { state: seed };
        // The first draw for neighbouring seeds is almost identical. Decouple patrols
        // from the breach stream so a room added to one route cannot reroll every pack.
        random.draw();
        let mut survey = random;
        survey.draw();
        let arrival = f64::from(from.count(1, 600)?);
        let level = usize::from(from.count(0, 4)?);
        let site = from.count(0, 2)?;
        let drop = point(&mut from)?;
        let landing = [drop[0], drop[1], from.turn()?];
        let exit = point(&mut from)?;
        let relay = point(&mut from)?;
        let roll = point(&mut from)?;
        let recorder = point(&mut from)?;
        let release = point(&mut from)?;
        // Each work point must be the centre of the room that the plan gives that role.
        // Both arrive in whole millimetres. The landing can be offset from the exit.
        let targets = [exit, relay, roll, recorder, release];
        if targets.iter().enumerate().any(|(i, at)| targets[..i].contains(at)) {
            return None;
        }
        // Register on a candidate so a rejected order cannot leave any sealed doors on the caller's ground.
        let mut sealed = land.clone();
        let mut door = || Door::read(&mut from, &mut sealed);
        let doors = [door()?, door()?, door()?];
        let mut rooms = Vec::new();
        let mut roles = 0_u8;
        let mut services = Vec::new();
        for _ in 0..from.count(9, 24)? {
            let at = point(&mut from)?;
            let role = from.count(0, 5)?;
            if role < 5 {
                if roles & (1 << role) != 0 || at != targets[usize::from(role)] {
                    return None;
                }
                roles |= 1 << role;
            }
            if role == 5 {
                services.push(at);
            }
            rooms.push(Room::new(at, role, level, &mut survey));
        }
        let mut finds = Finds::read(&mut from)?;
        let after = crate::aftermath::read(&mut from)?;
        if after & crate::aftermath::INFESTED != 0 {
            // One additional sentry detail in the first quiet side room. All normal warnings and limits still apply.
            if let Some(room) = rooms.iter_mut().find(|room| services.contains(&room.at) && !room.stirs) {
                room.stirs = true;
            }
        }
        if roles != 31 || !from.0.is_empty() || !finds.one_case() {
            return None;
        }
        finds.case_locked = true;

        // Prove the sequence on a copy using the very same navigation updates as during play. Nobody needs
        // the shortcut to reach the roll or to get home. A sealed door must also stop a shot.
        sealed.lead(drop[0], drop[1], sealed.step * 1.5);
        let reached = |map: &Land, [x, z]: Point| map.past(x, z).is_none() && map.free(x, z, 0.38) && map.reaches(x, z);
        if ![drop, exit, relay].into_iter().all(|at| reached(&sealed, at))
            || [roll, release, recorder].into_iter().any(|at| reached(&sealed, at))
        {
            return None;
        }
        let mut check = sealed.clone();
        check.raze(doors[0].solid);
        if !reached(&check, roll) || !reached(&check, release) || reached(&check, recorder) {
            return None;
        }
        check.raze(doors[1].solid);
        if !reached(&check, recorder)
            || !finds.within(&check, |at| reached(&check, at))
            || !rooms.iter().all(|room| reached(&check, room.at))
        {
            return None;
        }
        // An older custom layout need not have an accessible service room. Preserve its original orders.
        let panel = services.into_iter().find(|&at| reached(&sealed, at));
        let incident = Incident::plan(seed, panel);
        if incident.job == Job::Cold {
            let mut reverse = sealed.clone();
            reverse.raze(doors[2].solid);
            if !reached(&reverse, roll) || !reached(&reverse, release) {
                return None;
            }
        }
        *land = sealed;
        Some(Self {
            landing,
            level,
            exit: Transmitter::new(exit[0], exit[1], arrival),
            finds,
            outcome: None,
            t: 0.,
            relay,
            roll,
            recorder,
            release,
            doors,
            incident,
            charge: None,
            powered: false,
            shortcut: false,
            hands: [Hands::empty(); SEATS],
            site,
            guardian: encounters::guardian(seed),
            flank: None,
            rooms,
            director: encounters::Director::new(seed, site, level),
            random,
            warning: None,
            waiting: VecDeque::new(),
            quiet: 2.,
            next: 0.,
        })
    }

    pub(crate) fn write_evidence(&self, out: &mut Writer<'_>) {
        out.flag("powered", self.powered && self.incident.isolated);
        out.flag("recorder", !self.finds.case_locked);
    }

    pub(crate) fn offers(&self, run: &Run) -> Option<Use> {
        if self.outcome.is_some() || run.occupied() || run.attends() {
            return None;
        }
        let near = |at| run.drop_range(at, REACH) < REACH;
        let route = &self.incident;
        if route.contract.kind > 0 {
            if let Some(action) = self.contract_offer(run) {
                return Some(Use::Site(action));
            }
        } else {
            if route.panel.is_some_and(near) && !route.isolated && self.exit.phase == Exit::Locked {
                return Some(Use::Panel);
            }
            if !self.powered && self.charge.is_none() && near(self.relay) && (route.job != Job::Cold || route.copied) {
                return Some(Use::Relay);
            }
            if !route.copied && (route.intake || self.shortcut) && near(self.roll) {
                return Some(Use::Roll);
            }
            if route.copied
                && route.job == Job::Send
                && self.exit.phase == Exit::Locked
                && (near(self.relay) || near(self.release))
            {
                return Some(Use::Send);
            }
            if self.powered && !self.shortcut && near(self.release) {
                return Some(Use::Release);
            }
        }
        if route.copied && self.finds.case_locked && near(self.recorder) {
            return Some(Use::Box);
        }
        if self.exit.phase == Exit::Ready && near([self.exit.x, self.exit.z]) {
            return Some(Use::Call);
        }
        self.finds.near(run).map(Use::Take).or_else(|| self.return_offer(run))
    }

    fn act(&mut self, run: &mut Run, what: Use) {
        match what {
            Use::Site(action) => self.contract_act(run, action),
            Use::Panel => {
                self.incident.isolated = true;
                if self.incident.job == Job::Cold {
                    self.freight(run);
                }
                if let Some([x, z]) = self.incident.panel {
                    run.sound_at("lock", x, z);
                }
                self.advance(run);
            }
            Use::Send => {
                if run.near(self.release[0], self.release[1]) < REACH {
                    self.freight(run);
                }
                run.sound_at("lock", run.player.x, run.player.z);
                self.exit.unlock();
            }
            Use::Relay => {
                self.charge = Some(CHARGE);
                self.warn(run, self.relay, encounters::Beat::Relay);
            }
            Use::Roll => {
                self.incident.copied = true;
                self.advance(run);
                self.doors[1].open(run);
                self.warn(run, self.roll, encounters::Beat::Roll);
            }
            Use::Box => {
                self.finds.case_locked = false;
                self.warn(run, self.recorder, encounters::Beat::Recorder);
            }
            Use::Release => self.freight(run),
            Use::Drain(end) => self.contain(run, end),
            Use::Call => {
                self.transmit_load(run);
                self.exit.call();
                self.next = self.t + 1.;
            }
            Use::Take(id) => self.finds.take(run, id),
        }
    }

    /// Apply releases for every seat before any seat can benefit from its partner.
    pub(crate) fn release_hands(&mut self, held: [bool; SEATS]) {
        for (hand, pressing) in self.hands.iter_mut().zip(held) {
            if !pressing {
                *hand = Hands::empty();
            }
        }
    }

    pub(crate) fn work(&mut self, run: &mut Run, held: bool, dt: f64) {
        let offer = held.then(|| self.offers(run)).flatten();
        let speed = match offer {
            Some(Use::Drain(end)) if self.coupled(run.seat, end, run) => 4.,
            Some(Use::Take(_) | Use::Roll | Use::Box) => run.soldier.search_speed(),
            _ => 1. / run.soldier.repair_time(),
        };
        if let Some(what) = self.hands[run.seat].work(held, || offer.map(|what| (what, what.seconds())), dt * speed) {
            self.act(run, what);
        }
    }

    pub(crate) fn tick(&mut self, run: &mut Run, dt: f64) {
        if self.outcome.is_some() {
            return;
        }
        self.t += dt;
        if let Some(land) = &mut run.land {
            land.cycle_hoist(self.t);
        }
        self.contract_tick(run, dt);
        self.environment(run, dt);
        self.return_tick(run, dt);
        if let Some(left) = &mut self.charge
            && run.at_station(self.relay, BESIDE, None).is_some()
        {
            *left -= dt;
            if *left <= 0. {
                self.charge = None;
                self.powered = true;
                self.advance(run);
            }
        }
        if self.exit.tick(dt) {
            let inside = run.board(self.exit.x, self.exit.z, CIRCLE);
            self.outcome = Some(if inside { Outcome::Out } else { Outcome::Left });
            return;
        }
        self.encounters(run);
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        out.open("expedition", "{");
        out.number("t", self.t);
        if let Some(lift) = run.land.as_ref().and_then(|land| land.hoist_rise()) {
            out.number("lift", lift);
        }
        // The ear follows this seat. Use the local room rather than the commander's position.
        let space = if run.near(self.recorder[0], self.recorder[1]) < 14. {
            "chamber"
        } else if self.rooms.iter().any(|room| run.near(room.at[0], room.at[1]) < 12.) {
            ["hold", "stone", "steel"][usize::from(self.site)]
        } else if self.site == 1 {
            "tunnel"
        } else {
            "duct"
        };
        out.text("acoustics", space);
        self.incident.write(out, self.t);
        self.incident.line.write(out, self.t);
        out.flag("powered", self.powered);
        out.flag("recovered", self.incident.copied);
        out.flag("opened", !self.finds.case_locked);
        out.flag("shortcut", self.shortcut);
        write_moment(out, "charge", self.charge);
        if self.charge.is_some() {
            match run.at_station(self.relay, BESIDE, None) {
                Some(guard) => out.text("relayGuard", guard),
                None => out.null("relayGuard"),
            }
        }
        self.write_encounters(out, run);
        let offer = self.offers(run);
        self.write_contract(out, offer, run);
        let target = if let Some(Use::Take(id)) = offer { Some(id) } else { None };
        self.finds.write(out, run, target);
        self.exit.write(out);
        self.hands[run.seat].write(out, offer.map(|what| (what, what.seconds())), Use::name);
        write_outcome(out, run.dead, self.outcome);
        out.close("}");
    }
}
