//! The Last Shift. A Company restores a relay, recovers the crew roll and transmits from where it came in.
//! The recorder beyond the roll opens a weapon case. A latch on the inside opens a short way home and a cache.
//! The squad can leave either alone. All of this runs once per tick in the mission, wherever it is played from.

mod encounters;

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
    Relay,
    Roll,
    Box,
    Release,
    Call,
    Take(usize),
}

impl Use {
    const fn seconds(self) -> f64 {
        match self {
            Self::Relay => 1.4,
            Self::Roll => 2.5,
            Self::Box => 2.,
            Self::Release => 0.8,
            Self::Call => 1.,
            Self::Take(_) => TAKES,
        }
    }

    const fn name(self) -> &'static str {
        match self {
            Self::Relay => "relay",
            Self::Roll => "roll",
            Self::Box => "box",
            Self::Release => "release",
            Self::Call => "call",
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
    charge: Option<f64>,
    powered: bool,
    shortcut: bool,
    hands: [Hands<Use>; SEATS],
    site: u16,
    guardian: u8,
    flank: Option<Point>,
    rooms: Vec<Room>,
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
        for _ in 0..from.count(9, 24)? {
            let at = point(&mut from)?;
            let role = from.count(0, 5)?;
            if role < 5 {
                if roles & (1 << role) != 0 || at != targets[usize::from(role)] {
                    return None;
                }
                roles |= 1 << role;
            }
            rooms.push(Room::new(at, role, level, &mut survey));
        }
        let mut finds = Finds::read(&mut from)?;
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
            charge: None,
            powered: false,
            shortcut: false,
            hands: [Hands::empty(); SEATS],
            site,
            guardian: encounters::guardian(seed),
            flank: None,
            rooms,
            random,
            warning: None,
            waiting: VecDeque::new(),
            quiet: 2.,
            next: 0.,
        })
    }

    pub(crate) fn offers(&self, run: &Run) -> Option<Use> {
        if self.outcome.is_some() || run.occupied() || run.attends() {
            return None;
        }
        let near = |at| run.drop_range(at, REACH) < REACH;
        if !self.powered && self.charge.is_none() && near(self.relay) {
            return Some(Use::Relay);
        }
        if self.powered {
            if self.exit.phase == Exit::Locked && near(self.roll) {
                return Some(Use::Roll);
            }
            if !self.shortcut && near(self.release) {
                return Some(Use::Release);
            }
            if self.exit.phase != Exit::Locked && self.finds.case_locked && near(self.recorder) {
                return Some(Use::Box);
            }
            if self.exit.phase == Exit::Ready && near([self.exit.x, self.exit.z]) {
                return Some(Use::Call);
            }
        }
        self.finds.near(run).map(Use::Take)
    }

    fn act(&mut self, run: &mut Run, what: Use) {
        match what {
            Use::Relay => {
                self.charge = Some(CHARGE);
                self.warn(run, self.relay, encounters::Beat::Relay);
            }
            Use::Roll => {
                self.exit.unlock();
                self.doors[1].open(run);
                self.warn(run, self.roll, encounters::Beat::Roll);
            }
            Use::Box => {
                self.finds.case_locked = false;
                self.warn(run, self.recorder, encounters::Beat::Recorder);
            }
            Use::Release => {
                self.shortcut = true;
                self.doors[2].open(run);
                let [x, z] = self.release;
                let clear = run
                    .land
                    .as_ref()
                    .is_some_and(|land| land.free(x, z - 3., 0.6) && land.straight(self.release, [x, z - 3.], 0.3));
                run.leave_crate(if clear { [x, z - 3.] } else { self.release });
            }
            Use::Call => {
                self.exit.call();
                self.next = self.t + 1.;
            }
            Use::Take(id) => self.finds.take(run, id),
        }
    }

    pub(crate) fn work(&mut self, run: &mut Run, held: bool, dt: f64) {
        let offer = held.then(|| self.offers(run)).flatten();
        let speed = match offer {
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
        if let Some(left) = &mut self.charge
            && run.guarded(self.relay[0], self.relay[1], BESIDE)
        {
            *left -= dt;
            if *left <= 0. {
                self.charge = None;
                self.powered = true;
                self.doors[0].open(run);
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
        out.flag("powered", self.powered);
        out.flag("recovered", self.exit.phase != Exit::Locked);
        out.flag("opened", !self.finds.case_locked);
        out.flag("shortcut", self.shortcut);
        write_moment(out, "charge", self.charge);
        self.write_encounters(out, run);
        let offer = self.offers(run);
        let target = if let Some(Use::Take(id)) = offer { Some(id) } else { None };
        self.finds.write(out, run, target);
        self.exit.write(out);
        self.hands[run.seat].write(out, offer.map(|what| (what, what.seconds())), Use::name);
        write_outcome(out, run.dead, self.outcome);
        out.close("}");
    }
}
