//! A fight for ground, by the shape Star Wars Battlefront gives one: command posts to take and hold, an army on each
//! side with only so many reinforcements, and the squad beside its own. Holding more posts drains the other side's.
//! A side with nobody left to send breaks, and one that holds every post for long enough wins at once. Then the way
//! out, with a rearguard after it. `post.rs` is a post, `army.rs` who is sent where, `march.rs` what a soldier does and
//! `armour.rs` the vehicles.
//! Every number here is Claude's, under the owner's leave.

use crate::extraction::{CIRCLE as RING, Phase as Exit, Transmitter};
use crate::json::Writer;
use crate::land::{Land, Road};
use crate::maths::{Random, hypot, max};
use crate::operation::{Hands, Outcome, write_moment, write_outcome};
use crate::parts::Enemy;
use crate::run::Run;
use crate::spoils::{Finds, TAKES};
use crate::squad::SEATS;
use crate::tables::{FACTION_KEYS, Gun};
use crate::whole::Reader;
use alloc::sync::Arc;
use alloc::vec::Vec;

mod armour;
mod army;
mod battery;
mod combined;
pub(crate) use combined::SupportFlight;
mod crew;
mod lane;
mod march;
mod theater;
pub(crate) use march::round;
mod post;

use armour::Armour;
pub(crate) use armour::relief::{Escort, MotorPool};
use armour::route::Drives;
use army::Army;
pub(crate) use march::March;
use post::Post;
pub(crate) use theater::Reservist;

/// The form `Conquest::read` takes.
pub const FORM: i32 = 3;
const MAX_POSTS: u16 = 7;
/// Half the space a reserve section needs, in metres. Both lines must fit wherever their shared road leads.
const RESERVE_RADIUS: f64 = 0.38;

/// How many times the squad can bring one of its own back, by difficulty.
pub(crate) const REVIVES: [u32; 5] = [5, 4, 4, 3, 3];
/// The reinforcements a side loses each second for every post the other holds more than it does.
const DRAIN: f64 = 0.06;
/// What the garrison of the side that has the planet adds to its reinforcements.
const GARRISON: f64 = 20.;
/// Seconds a side holds every post before the field is its own.
const SWEEP: f64 = 20.;
/// Seconds between two parts of the rearguard, and how far from the way out they come up, metres.
const REAR_GAP: f64 = 11.;
const REAR: [f64; 2] = [48., 85.];
/// From how near the way out is called, metres, and the seconds that takes.
const REACH: f64 = 3.6;
const CALLS: f64 = 1.;
/// Seconds it takes to get to a vehicle's gun, and to get out again.
const MANS: f64 = 0.4;

/// Whose. The squad's own army is always the first.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Side {
    Ours,
    Theirs,
}

impl Side {
    const BOTH: [Self; 2] = [Self::Ours, Self::Theirs];
    const fn other(self) -> Self {
        match self {
            Self::Ours => Self::Theirs,
            Self::Theirs => Self::Ours,
        }
    }
    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Ours => "ours",
            Self::Theirs => "theirs",
        }
    }
}

/// What a difficulty changes.
struct Level {
    /// Each side's reinforcements, and how many of them fight at once.
    strength: [f64; 2],
    most: [u32; 2],
    /// How many of theirs, Scouts apart, take aim at the squad together.
    aims: usize,
    /// How soon better men come (`rank::recruit`), and how many the rearguard is.
    press: u32,
    rear: u32,
}

const LEVELS: [Level; 5] = [
    Level { strength: [110., 90.], most: [12, 12], aims: 2, press: 0, rear: 8 },
    Level { strength: [110., 130.], most: [12, 14], aims: 3, press: 1, rear: 12 },
    Level { strength: [105., 150.], most: [16, 20], aims: 3, press: 2, rear: 16 },
    Level { strength: [98., 182.], most: [20, 24], aims: 4, press: 2, rear: 20 },
    Level { strength: [96., 186.], most: [24, 28], aims: 4, press: 3, rear: 24 },
];

/// What E does.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Use {
    Call,
    /// Takes the gun of the vehicle of this number.
    Man(u32),
    Leave,
    /// Takes up a find, by its place among them.
    Take(usize),
}

/// The mission as it stands.
#[derive(Clone, Debug, PartialEq)]
pub struct Conquest {
    /// Seconds into it.
    t: f64,
    pub(crate) level: usize,
    pub(crate) landing: [f64; 3],
    /// Whose colours each side wears, and whether the squad's is the one that attacks.
    colours: [Gun; 2],
    attacks: bool,
    posts: Vec<Post>,
    crossings: Vec<army::front::Crossing>,
    /// The way to each post, then extraction, then the routes between the posts.
    roads: Arc<[Road]>,
    /// The same places for its vehicles.
    drives: Arc<[Drives]>,
    armies: [Army; 2],
    armour: Armour,
    theater: alloc::boxed::Box<theater::Theater>,
    combined: alloc::boxed::Box<combined::Combined>,
    battery: alloc::boxed::Box<battery::Battery>,
    /// The squad's side of the field: soldiers as the enemy's are, on the other side.
    friends: Vec<Enemy>,
    pub(crate) finds: Finds,
    pub(crate) exit: Transmitter,
    random: Random,
    /// Each commander's, by seat.
    pub(crate) hands: [Hands<Use>; SEATS],
    /// When the field was won.
    won: Option<f64>,
    /// How many of the rearguard are still to come, and when the next of them do.
    rear: u32,
    next: f64,
    pub(crate) outcome: Option<Outcome>,
}

impl Conquest {
    pub(crate) fn order(&self) -> Option<u8> {
        self.theater.enabled.then_some(self.theater.variant)
    }

    /// Full, individually simulated infantry. Extra assault sections scale independently
    /// of the limit on simultaneous aimed attacks against the squad.
    fn line_strength(level: usize, side: Side, field: &theater::Theater) -> u32 {
        let base = LEVELS[level].most[side as usize];
        if !field.enabled {
            return base;
        }
        let pairs = match side {
            Side::Ours => [1, 2, 3, 4, 5][level],
            Side::Theirs => [2, 3, 4, 5, 6][level],
        };
        base + pairs * 2 + if field.variant == 5 { 4 } else { 0 }
    }

    /// The mission `bytes` describe on this ground, or nothing where they do not fit it. Whole numbers of four bytes:
    /// the form, the seed, the seconds the way out takes to arrive, the difficulty from 0 to 4, the squad's faction and
    /// the other side's by their place in `FACTION_KEYS`, 1 where the squad's side attacks, and who has the planet, 0
    /// for neither, 1 for the squad's side and 2 for the other; then points in millimetres: the landing, with the way
    /// it faces in millionths of a radian clockwise from north, and the way out; then the count of posts, each a point
    /// and who holds it, as who has the planet; the count of the corners of the vehicles' lane, each a point; and the
    /// finds (`Finds::read`). New fields carry a versioned theater, battle and campaign record after the finds.
    #[must_use]
    pub fn read(bytes: &[u8], land: &mut Land) -> Option<Self> {
        let mut from = Reader(bytes);
        if from.whole()? != FORM {
            return None;
        }
        let seed = from.whole()?.cast_unsigned();
        let arrival = f64::from(from.count(1, 600)?);
        let level = usize::from(from.count(0, 4)?);
        let colours = [from.count(0, 3)?, from.count(0, 3)?].map(|at| FACTION_KEYS[usize::from(at)]);
        let attacks = from.count(0, 1)? == 1;
        let whose = |at: u16| [None, Some(Side::Ours), Some(Side::Theirs)][usize::from(at)];
        let garrison = whose(from.count(0, 2)?);
        let landing = [from.metres()?, from.metres()?, from.turn()?];
        let exit = [from.metres()?, from.metres()?];
        let mut posts = Vec::new();
        for _ in 0..from.count(3, MAX_POSTS)? {
            posts.push(Post::new([from.metres()?, from.metres()?], whose(from.count(0, 2)?)));
        }
        let mut lane = Vec::new();
        for _ in 0..from.count(0, 400)? {
            lane.push([from.metres()?, from.metres()?]);
        }
        let finds = Finds::read(&mut from)?;
        let mut theater = theater::Theater::read(&mut from, seed, posts.len())?;
        if !from.0.is_empty() || colours[0] == colours[1] {
            return None;
        }
        land.lead(landing[0], landing[1], land.step * 1.5);
        let mut places: Vec<_> = posts.iter().map(|post| post.at).chain([exit]).collect();
        let reached = |[x, z]: [f64; 2]| land.free(x, z, 0.38) && land.reaches(x, z);
        if !reached([landing[0], landing[1]]) || !places.iter().all(|&at| reached(at)) || !finds.within(land, reached) {
            return None;
        }
        let at: Vec<_> = posts.iter().map(|post| post.at).collect();
        let crossings = army::front::crossings(&posts, land);
        places.extend(crossings.iter().map(|crossing| crossing.at));
        let mut armour = Armour::new(&lane, &at, level > 0);
        armour.set_roster(seed);
        theater.assign(armour.motor_pool());
        let rules = &LEVELS[level];
        let armies = Side::BOTH.map(|side| {
            let more = if garrison == Some(side) { GARRISON } else { 0. };
            let reserve = theater.reserves(level, side);
            Army::new(rules.strength[side as usize] + more + reserve, Self::line_strength(level, side, &theater))
        });
        Some(Self {
            t: 0.,
            level,
            landing,
            colours,
            attacks,
            posts,
            crossings,
            drives: Drives::all(land, places.iter().copied()).into(),
            roads: land.roads_for(places, land.step * 1.5, RESERVE_RADIUS),
            armies,
            armour,
            theater: alloc::boxed::Box::new(theater),
            combined: alloc::boxed::Box::default(),
            battery: alloc::boxed::Box::default(),
            friends: Vec::new(),
            finds,
            exit: Transmitter::new(exit[0], exit[1], arrival),
            random: Random { state: seed },
            hands: [Hands::empty(); SEATS],
            won: None,
            rear: rules.rear,
            next: 0.,
            outcome: None,
        })
    }

    /// The same road for a reserve section and the soldiers who leave it. Skip samples under a parked
    /// hull and take the same corners a squadmate would on the way past.
    fn march_toward(&self, run: &Run, land: &Land, road: usize, at: [f64; 2], post: [f64; 2], side: f64) -> [f64; 2] {
        let on = |point| land.along_road(&self.roads[road], point);
        let next = on(at).unwrap_or(post);
        let feet = land.height(at[0], at[1]);
        if !run.vehicles.is_empty() || self.on_works(run, next, feet) {
            let path = core::iter::successors(Some(next), |&point| on(point)).take(crate::vehicle::round::SKIPS);
            let free = |&point: &[f64; 2]| Self::off_hulls(run, point) && !self.on_works(run, point, feet);
            let around = |past| run.round_hulls_on(at, past, feet, crate::vehicle::driver::ELBOW, Some(RESERVE_RADIUS));
            if let Some(by) = path.filter(free).find_map(around)
                && by != next
            {
                return by;
            }
        }
        // Form up again on the far side. A full offset around a corner can be longer than the step
        // to it and keep the file turning around that same sample.
        let gap = apart(at, next);
        if gap < 1. || side == 0. {
            return next;
        }
        let aside = [1., 0.5, 0.2].map(|share| {
            let off = side * share / gap;
            [next[0] - (next[1] - at[1]) * off, next[1] + (next[0] - at[0]) * off]
        });
        let clear = |&to: &[f64; 2]| {
            apart(to, next) <= gap
                && land.straight(at, to, RESERVE_RADIUS)
                && land.straight(to, next, RESERVE_RADIUS)
                && Self::off_hulls(run, to)
                && self.field_clear(run, at, to, feet)
        };
        aside.into_iter().find(clear).unwrap_or(next)
    }

    /// How many of the enemy, Scouts apart, may take aim at the squad together.
    pub(crate) const fn aims(&self) -> usize {
        LEVELS[self.level].aims
    }

    /// What E does where the player is, and the seconds it takes: out of a vehicle, a call for the way out, a
    /// find or a vehicle's gun.
    pub(crate) fn offers(&self, run: &Run) -> Option<(Use, f64)> {
        if self.outcome.is_some() {
            return None;
        }
        if run.gunner.is_some() {
            return (!run.riding()).then_some((Use::Leave, MANS));
        }
        if run.occupied() || run.attends() {
            return None;
        }
        if self.exit.phase == Exit::Ready && run.near(self.exit.x, self.exit.z) < REACH {
            return Some((Use::Call, CALLS));
        }
        if let Some(id) = self.finds.near(run) {
            return Some((Use::Take(id), TAKES));
        }
        Some((Use::Man(self.mount(run)?), MANS))
    }

    pub(crate) fn work(&mut self, run: &mut Run, held: bool, dt: f64) {
        let mut hands = self.hands[run.seat];
        match hands.work(held, || self.offers(run), dt / run.soldier.repair_time()) {
            Some(Use::Call) => {
                self.exit.call();
                self.next = self.t + 4.;
            }
            Some(Use::Man(id)) => self.commandeer(run, id),
            Some(Use::Leave) => self.dismount(run),
            Some(Use::Take(id)) => self.finds.take(run, id),
            None => {}
        }
        self.hands[run.seat] = hands;
    }

    pub(crate) fn tick(&mut self, run: &mut Run, dt: f64) {
        if self.t == 0. {
            self.open(run);
        }
        self.t += dt;
        if self.theater.enabled {
            self.progress_theater(run, dt);
        }
        run.back(self.outcome.is_none() && self.armies[0].strength > 0.);
        self.send_medics(run);
        self.direct_fire(run);
        self.friends_act(run, dt);
        self.armour_acts(run, dt);
        if self.theater.enabled {
            self.combined_acts(run);
            self.record_field(run);
        }
        self.count(run);
        self.tend_posts(run, dt);
        self.command(run, dt);
        self.settle(run, dt);
        if self.exit.tick(dt) {
            let inside = run.board(self.exit.x, self.exit.z, RING);
            self.outcome = Some(if inside { Outcome::Out } else { Outcome::Left });
        }
    }

    /// Who stands at each post, and what that makes of it.
    fn tend_posts(&mut self, run: &mut Run, dt: f64) {
        self.theater.squad = 0;
        for id in 0..self.posts.len() {
            let [x, z] = self.posts[id].at;
            let [ours, theirs] = Side::BOTH.map(|side| self.around(run, side, [x, z], post::CIRCLE));
            let squad = f64::from(run.standing_within(x, z, post::CIRCLE));
            if squad > 0. {
                self.theater.squad |= 1 << id;
            }
            let (ours, theirs, pace) = self.line_at(run, id, ours, theirs);
            let post = &mut self.posts[id];
            post.near = [ours, theirs];
            if self.won.is_some() || !post.tend([ours + squad * post::SQUAD, theirs], self.t, dt * pace) {
                continue;
            }
            // What is brought down with the first soldiers to hold it.
            if post.holder == Some(Side::Ours) {
                run.sound_at("supply", x, z);
                if !run.fallen() {
                    run.stock_up();
                }
                run.others_too(Run::stock_up);
            }
        }
    }

    /// How many of a side stand within `far` metres of a place.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn around(&self, run: &Run, side: Side, at: [f64; 2], far: f64) -> f64 {
        self.soldiers(run, side).filter(|foe| apart([foe.x, foe.z], at) < far).count() as f64
    }

    /// A side's soldiers on their feet.
    fn soldiers<'a>(&'a self, run: &'a Run, side: Side) -> impl Iterator<Item = &'a Enemy> {
        let all = match side {
            Side::Ours => &self.friends,
            Side::Theirs => &run.host,
        };
        all.iter().filter(|foe| foe.hp > 0. && foe.t >= 0. && (!self.theater.enabled || foe.march.is_some()))
    }

    /// The reinforcements that go, and who has won by it.
    fn settle(&mut self, run: &mut Run, dt: f64) {
        if self.won.is_some() || self.outcome.is_some() {
            return;
        }
        let held = Side::BOTH.map(|side| self.posts.iter().filter(|post| post.holder == Some(side)).count());
        for side in Side::BOTH {
            let (mine, others) = (held[side as usize], held[side.other() as usize]);
            let sweeping = mine == self.posts.len() && self.sweep_clear(run, side);
            let army = &mut self.armies[side as usize];
            army.strength = max(0., army.strength - DRAIN * others.saturating_sub(mine) as f64 * dt);
            army.sweep = if sweeping { army.sweep + dt } else { 0. };
        }
        let beaten =
            |side: Side| self.armies[side as usize].strength <= 0. || self.armies[side.other() as usize].sweep >= SWEEP;
        let lost = beaten(Side::Ours);
        if beaten(Side::Theirs) || (!lost && self.objective_won(dt)) {
            self.won = Some(self.t);
            self.theater.withdraw();
            self.exit.unlock();
            self.scuttle(run, Side::Theirs);
            for foe in run.host.iter_mut().filter(|foe| foe.hp > 0.) {
                if let Some(march) = &mut foe.march {
                    march.pull_out(self.t + 0.4 + self.random.draw() * 2.4);
                }
            }
        } else if lost {
            self.outcome = Some(Outcome::Lost);
        }
    }

    /// The squad's flags, bit zero for post A. Ownership freezes when the field is won.
    pub(crate) fn held_posts(&self) -> u32 {
        let mut held = 0;
        for (index, post) in self.posts.iter().enumerate() {
            if post.holder == Some(Side::Ours) {
                held |= 1 << index;
            }
        }
        held
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        out.open("conquest", "{");
        out.number("t", self.t);
        out.whole("level", self.level as u32);
        out.text("ours", self.colours[0].name());
        out.text("theirs", self.colours[1].name());
        out.flag("attacks", self.attacks);
        out.open("posts", "[");
        for post in &self.posts {
            post.write(out);
        }
        out.close("]");
        self.maneuvers(out);
        self.write_directive(out);
        out.open("armies", "[");
        for army in &self.armies {
            army.write(out, SWEEP);
        }
        out.close("]");
        out.open("friends", "[");
        for foe in &self.friends {
            crate::state::enemy(out, foe, run.sunk(foe), run.t);
        }
        out.close("]");
        out.open("medics", "[");
        for slot in self.patients() {
            out.whole("", slot);
        }
        out.close("]");
        write_moment(out, "won", self.won);
        let offer = self.offers(run);
        let target = if let Some((Use::Take(id), _)) = offer { Some(id) } else { None };
        self.finds.write(out, run, target);
        self.exit.write(out);
        // Whether the squad is in the fight, for the music.
        out.flag("hunted", self.soldiers(run, Side::Theirs).any(|foe| run.nearest(foe.x, foe.z) < 60.));
        self.hands[run.seat].write(out, offer, |what| match what {
            Use::Call => "call",
            Use::Man(_) => "man",
            Use::Leave => "leave",
            Use::Take(_) => "take",
        });
        self.armour.write(out, run);
        if self.theater.enabled {
            self.write_theater(out);
            self.write_combined(out, run);
        }
        write_outcome(out, run.dead, self.outcome);
        out.close("}");
    }
}

/// Ground troops judge range across the chart as before. When someone is on a deck, use the
/// slant range for target selection, keeping distance and the shot itself, even directly overhead.
fn fighting_distance(land: &Land, one: &Enemy, other: &Enemy) -> f64 {
    if land.upstairs([one.x, one.lift, one.z]) || land.upstairs([other.x, other.lift, other.z]) {
        hypot(&[one.x - other.x, one.lift - other.lift, one.z - other.z])
    } else {
        apart([one.x, one.z], [other.x, other.z])
    }
}

fn apart([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> f64 {
    separation(x - tx, z - tz)
}

// Materialise the pair for hypot once in the WebAssembly module, shared by every field distance.
#[cfg_attr(target_arch = "wasm32", inline(never))]
fn separation(dx: f64, dz: f64) -> f64 {
    hypot(&[dx, dz])
}

#[cfg(test)]
mod aid_tests;
#[cfg(test)]
pub(crate) mod tests;
