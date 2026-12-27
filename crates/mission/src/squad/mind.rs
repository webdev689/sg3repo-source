//! What a squadmate does from one tick to the next: where their order takes them and how they get there, when they see
//! to themselves, and whom they face. They go by the ways the creatures do, at the paces a soldier has.

use super::arms::Shot;
use super::{FRESH, Mate, Order, RISES, Squad, apart};
use crate::extraction::{CIRCLE, Phase as Exit};
use crate::foes::navigation::{MARGIN, RADIUS};
use crate::json::Writer;
use crate::land::LEADS;
use crate::land::Land;
use crate::land::vertical::Guide;
use crate::maths::{angle, clamp, hypot, max, min, mix};
use crate::operation::Operation;
use crate::parts::{Action, Status};
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

/// Seconds they go on shooting at whatever they see once a fight has gone quiet.
pub(super) const ANGRY: f64 = 6.;
/// Seconds between two looks round, for an enemy and for the way.
const LOOKS: f64 = 0.2;
/// A soldier's paces, metres a second: at a run, at a walk, stooped, and with another over their shoulders.
const RUN: f64 = 6.25;
const WALK: f64 = 3.95;
const STOOPED: f64 = 1.84;
pub(crate) const LADEN: f64 = 2.6;
/// Half the room they need on their way, as whatever else walks these ways does, and what they leave the rest of the
/// squad, metres.
const ROOM: f64 = RADIUS + MARGIN;
const ELBOW: f64 = 0.95;
/// How far aside they turn from what stands in their way, a step at a time, radians.
const TURNS: [f64; 5] = [0., 0.4, 0.8, 1.2, 1.55];
/// From this far they run to where they are wanted, and in a fight they stand and shoot up to this far from it.
const RUNS: f64 = 8.;
/// A place this near one of the squad is got to by the way to that one, metres: further than any of `PLACES`.
const BESIDE: f64 = 6.5;
const LEASH: f64 = 13.;
/// Nearer than this they give ground to an enemy, metres, at a pace most of them can match, and never so far that they
/// leave where they belong.
const BACKS: f64 = 3.;
const GIVES: f64 = 2.1;
/// Below this health they use a Medpatch, and below the second one even with an enemy at them.
const HURT: f64 = 55.;
const BADLY: f64 = 32.;
/// What each grade of Medpatch gives back, the seconds until it does, and until the hands are free again.
const HEALS: f64 = 25.;
const HEALS_AT: f64 = 1.04;
const PATCHES_IN: f64 = 1.14;
/// How far a trail's end may be from where they want to be before it is found anew, and the seconds between two.
const MOVED: f64 = 4.;
const PLANS: f64 = 1.;
/// Seconds without getting on that a shut gate is taken to be what stops them after.
const STOPPED: f64 = 0.3;
/// How much closer than ever before counts as getting nearer to whoever they are sent to, metres.
const NEARER: f64 = 0.25;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Mind {
    /// Seconds to the next look.
    pub(super) looks: f64,
    /// The enemy they shoot at, by its number, how long the gun has been on it, the rounds left of this pull, and
    /// when the next one may begin.
    pub(super) target: Option<u32>,
    pub(super) aimed: f64,
    pub(super) pull: u32,
    pub(super) rests: f64,
    /// Whether they are on their way, and the point they walk to on it.
    moving: bool,
    guide: Guide,
    falling: f64,
    steer: [f64; 2],
    /// The trail to somewhere far, which point of it is next, and when it was found.
    trail: Vec<[f64; 2]>,
    leg: usize,
    planned: f64,
    /// Seconds they have not got anywhere, and the side they last went round something by.
    stuck: f64,
    side: f64,
    /// Seconds into a Medpatch.
    mending: Option<f64>,
    /// The nearest they have been to whoever they are sent to, metres, and the seconds since they got any nearer.
    nearest: f64,
    pub(super) balked: f64,
}

impl Mind {
    pub(super) const fn new(slot: u32) -> Self {
        Self {
            // They do not all look at once.
            looks: LOOKS * slot as f64 / 4.,
            target: None,
            aimed: 0.,
            pull: 0,
            rests: 0.,
            moving: false,
            guide: Guide::EMPTY,
            falling: 0.,
            steer: [f64::NAN; 2],
            trail: Vec::new(),
            leg: 0,
            planned: -99.,
            stuck: 0.,
            side: 1.,
            mending: None,
            nearest: f64::INFINITY,
            balked: 0.,
        }
    }

    /// Off to somewhere else: whatever they had in mind for the last place is gone.
    pub(super) fn forget(&mut self) {
        (self.moving, self.steer, self.planned) = (false, [f64::NAN; 2], -99.);
        self.guide = Guide::EMPTY;
        self.trail.clear();
        (self.nearest, self.balked) = (f64::INFINITY, 0.);
    }

    /// A tick on their way to somebody who is still `gap` metres off.
    pub(super) fn nears(&mut self, gap: f64) {
        if gap < self.nearest - NEARER {
            (self.nearest, self.balked) = (gap, 0.);
        } else {
            self.balked += crate::tick::DT;
        }
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        match self.mending {
            Some(age) => out.number("mending", age),
            None => out.null("mending"),
        }
        out.unseen(|out| {
            match self.target {
                Some(id) => out.whole("target", id),
                None => out.null("target"),
            }
            out.number("steerX", self.steer[0]);
            out.number("steerZ", self.steer[1]);
            out.number("rests", self.rests);
            out.number("nearest", self.nearest);
            out.number("balked", self.balked);
        });
    }
}

/// Where a squadmate wants to be, how near is near enough, and whether they hurry.
#[derive(Clone, Copy, Debug)]
struct Goal {
    pad: Option<u32>,
    at: [f64; 2],
    slack: f64,
    hurry: bool,
    /// They go there whatever comes at them on the way.
    bent: bool,
    /// How high the floor is there, where a place they hold says it.
    feet: Option<f64>,
}

/// Where each belongs by the player, turned from the way the player goes and so far off: one ahead on either side,
/// where the player sees them and does not shoot past them, and one at the back. Then where they go when there is no
/// room.
const PLACES: [[(f64, f64); 4]; super::MOST] = [
    [(0.66, 5.2), (1.05, 3.6), (2.3, 3.2), (-2.6, 5.)],
    [(-0.72, 4.7), (-1.05, 3.6), (-2.3, 3.2), (2.6, 5.)],
    [(2.7, 3.8), (-2.7, 3.8), (2.1, 4.6), (-2.1, 4.6)],
];

/// The first of their places there is room at, `n` of those who follow.
pub(super) fn beside(land: &Land, me: [f64; 2], heading: f64, n: usize) -> Option<[f64; 2]> {
    let places = PLACES[n.min(super::MOST - 1)].iter().map(|&(turn, out)| {
        let bearing = heading + turn;
        [me[0] + out * libm::sin(bearing), me[1] - out * libm::cos(bearing)]
    });
    places.into_iter().find(|&spot| land.free(spot[0], spot[1], 0.4) && land.straight(me, spot, ROOM))
}

impl Mate {
    /// The deck can disappear under someone who cannot walk or is already wounded on the ground.
    pub(super) fn stands(&mut self, run: &Run, dt: f64) -> bool {
        let Some(land) = run.land.as_deref() else { return true };
        let [x, z] = self.at();
        let feet = self.body.motion.height;
        if self.mind.falling == 0. && feet <= land.height(x, z) + crate::land::STEP {
            return true;
        }
        let floor = land.floor_at(x, z, feet, RADIUS);
        if self.mind.falling == 0. && feet - floor <= crate::land::STEP {
            return true;
        }
        self.mind.falling += crate::traversal::GRAVITY * dt;
        self.mind.guide = Guide::EMPTY;
        let down = max(floor, feet - self.mind.falling * dt);
        self.body.motion.height = down;
        self.body.y += down - feet;
        (self.body.vx, self.body.vz, self.sprint) = (0., 0., false);
        if down == floor {
            self.mind.falling = 0.;
        }
        false
    }
}

impl Squad {
    /// Whom one of them keeps by, by pad, and where that is: the player who leads them, or once that one is down the
    /// nearest commander still standing.
    fn leader(&self, run: &Run, at: usize) -> (u32, [f64; 2]) {
        let from = self.mates[at].at();
        let me = (self.me, [run.player.x, run.player.z]);
        let others = self.mates.iter().filter(|mate| self.down.is_some() && mate.own.is_some() && mate.up());
        let nearest = others.min_by(|a, b| apart(a.at(), from).total_cmp(&apart(b.at(), from)));
        nearest.map_or(me, |mate| (mate.slot, mate.at()))
    }

    /// Which of those the player leads one is, from 0.
    fn place_of(&self, run: &Run, at: usize) -> usize {
        self.mates[..at].iter().filter(|mate| self.leads(run.seat, mate)).count()
    }

    /// What their order, their errand and the way out make of this tick.
    /// `door` is where they get in beside a player who sits in a vehicle.
    fn goal(&mut self, run: &Run, at: usize, door: Option<[f64; 2]>) -> Goal {
        let exit = run.operation.as_deref().map(Operation::exit);
        let slot = self.mates[at].slot;
        let ring = |exit: &crate::extraction::Transmitter, out: f64| {
            let turn = f64::from(slot) * 2.1;
            [exit.x + out * libm::sin(turn), exit.z + out * libm::cos(turn)]
        };
        let called = exit.filter(|exit| matches!(exit.phase, Exit::Arriving | Exit::Closing));
        if self.carries(slot) {
            // To the way out once it is called. Until then they stay by the player with whoever they carry.
            return match called {
                Some(exit) => Goal { pad: None, at: ring(exit, 2.4), slack: 1.2, hurry: true, bent: true, feet: None },
                None => {
                    let (pad, at) = self.leader(run, at);
                    Goal { pad: Some(pad), at, slack: 3., hurry: false, bent: true, feet: None }
                }
            };
        }
        if let Some(place) = self.mates[at].errand.and_then(|slot| self.place(run, slot)) {
            return Goal { pad: self.mates[at].errand, at: place, slack: 1.1, hurry: true, bent: true, feet: None };
        }
        if let Some(exit) = exit.filter(|exit| exit.phase == Exit::Closing) {
            // It goes in fifteen seconds, whatever they were told before.
            return Goal { pad: None, at: ring(exit, CIRCLE * 0.45), slack: 1.6, hurry: true, bent: true, feet: None };
        }
        if let Some(at) = door {
            return Goal { pad: None, at, slack: 0.7, hurry: true, bent: true, feet: None };
        }
        let (pad, me) = self.leader(run, at);
        let gap = apart(self.mates[at].at(), me);
        match self.mates[at].order {
            Order::Hold([x, feet, z]) => {
                Goal { pad: Some(slot), at: [x, z], slack: 0.9, hurry: false, bent: true, feet: Some(feet) }
            }
            Order::Regroup if gap > 5. => {
                Goal { pad: Some(pad), at: me, slack: 4., hurry: true, bent: true, feet: None }
            }
            _ => {
                self.mates[at].order = Order::Follow;
                let place = self.place_of(run, at);
                let heading = self.heading[pad as usize];
                let spot = run.land.as_deref().and_then(|land| beside(land, me, heading, place));
                // With no room anywhere they keep near, and out of the player's face.
                let (at, slack) = spot.map_or((me, 4.), |spot| (spot, 1.7));
                let aside = match run.operation.as_deref() {
                    Some(Operation::Hold(hold)) => hold.aside(me, at),
                    _ => None,
                };
                let (at, slack) = aside.map_or((at, slack), |spot| (spot, 1.7));
                Goal { pad: Some(pad), at, slack, hurry: gap > RUNS, bent: false, feet: None }
            }
        }
    }

    /// Where squadmates stand stopped on their way to somebody who is down, to the player who called them back, or out
    /// once the way out `closes`.
    pub(crate) fn stopped(&self, closes: bool) -> impl Iterator<Item = [f64; 2]> {
        let goes = move |mate: &&Mate| closes || mate.errand.is_some() || mate.order == Order::Regroup;
        let stands = |mate: &&Mate| mate.up() && !self.played(mate) && mate.mind.stuck > STOPPED;
        self.mates.iter().filter(goes).filter(stands).map(Mate::at)
    }

    /// The next point on their way to a place: straight there, by the way to whoever stands there, or by a trail.
    fn steer(&mut self, run: &Run, at: usize, goal: [f64; 2]) -> [f64; 2] {
        let Some(land) = run.land.as_deref() else { return goal };
        let from = self.mates[at].at();
        let gap = apart(from, goal);
        if gap < 30. && land.straight(from, goal, ROOM) {
            self.mates[at].mind.trail.clear();
            return goal;
        }
        // Whoever of the squad is there has a way to them worked out already.
        if gap < LEADS {
            let near = (0..4).filter(|&slot| slot != self.mates[at].slot);
            let there = near.filter_map(|slot| Some((slot, self.place(run, slot)?)));
            let slot = there.filter(|(_, place)| apart(*place, goal) < BESIDE).map(|(slot, _)| slot).next();
            if let Some(point) = slot.and_then(|slot| land.way_to(slot, from)) {
                self.mates[at].mind.trail.clear();
                return point;
            }
        }
        let t = run.t;
        let mind = &mut self.mates[at].mind;
        let there = mind.trail.last().is_some_and(|&end| apart(end, goal) < MOVED) && mind.stuck < 1.5;
        if !there && t - mind.planned > PLANS {
            (mind.planned, mind.leg, mind.stuck) = (t, 0, 0.);
            mind.trail = land.trail(from, goal).unwrap_or_default();
        }
        let mind = &mut self.mates[at].mind;
        while mind.trail.get(mind.leg).is_some_and(|&point| apart(from, point) < 1.6) {
            mind.leg += 1;
        }
        mind.trail.get(mind.leg).copied().unwrap_or(goal)
    }

    /// Their tick: what they do with their hands, where they go, whom they face, and the round they fire if they do.
    pub(super) fn think(&mut self, run: &mut Run, at: usize, door: Option<[f64; 2]>, dt: f64) -> Option<Shot> {
        self.mates[at].handle();
        // Down on one knee over somebody, or getting up themselves, they do nothing else.
        if self.busy(self.mates[at].slot) || run.t < self.mates[at].fresh - FRESH + RISES {
            let mate = &mut self.mates[at];
            (mate.body.vx, mate.body.vz, mate.sprint, mate.aim) = (0., 0., false, 0.);
            mate.mind.moving = false;
            return None;
        }
        let laden = self.carries(self.mates[at].slot);
        let look = {
            let mind = &mut self.mates[at].mind;
            mind.looks -= dt;
            let look = mind.looks <= 0.;
            if look {
                mind.looks += LOOKS;
            }
            look
        };
        if look {
            let target = if laden { None } else { self.pick(run, at) };
            let mind = &mut self.mates[at].mind;
            let id = target.map(|index| run.host[index].id);
            if id != mind.target {
                (mind.target, mind.aimed, mind.pull) = (id, 0., 0);
            }
        }
        let target = self.mates[at].mind.target;
        let target = run.host.iter().position(|foe| Some(foe.id) == target && foe.hp > 0. && !foe.phased());
        self.mend(run, at, target, dt);
        let goal = self.goal(run, at, door);
        if !self.stair_walk(run, at, goal, target, laden, dt) {
            self.walk(run, at, goal, target, look, laden, dt);
        }
        let mate = &mut self.mates[at];
        let free = mate.mind.mending.is_none() && !laden && !mate.sprint;
        let raised = target.is_some() && free && mate.action != Action::Reload;
        mate.aim = mix(mate.aim, f64::from(u8::from(raised)), 1. - libm::exp(-dt * 12.));
        match target {
            Some(index) if free => self.engage(run, at, index, dt),
            _ => {
                // Between fights they fill the magazine.
                if mate.rounds * 2 < mate.kit.arms().mag && mate.mind.mending.is_none() && !laden {
                    mate.reload();
                }
                None
            }
        }
    }

    /// A Medpatch, once they are hurt and have a moment, or cannot wait for one.
    pub(super) fn mend(&mut self, run: &mut Run, at: usize, target: Option<usize>, dt: f64) {
        let mate = &mut self.mates[at];
        let grade = self.grades[self.owners[mate.slot as usize]];
        if let Some(age) = mate.mind.mending {
            let now = age + dt;
            if age < HEALS_AT && now >= HEALS_AT {
                mate.body.hp = min(mate.soldier.max_hp(), mate.body.hp + HEALS * f64::from(grade + 1));
                let [x, z] = mate.at();
                run.enemy_sound("heal", x, z);
            }
            mate.mind.mending = (now < PATCHES_IN).then_some(now);
            return;
        }
        let near = target.is_some_and(|index| apart(mate.at(), [run.host[index].x, run.host[index].z]) < 9.);
        let due = mate.body.hp < if near { BADLY } else { HURT } && !mate.soldier.bionic_arm();
        if due && mate.patches > 0 && mate.action == Action::Idle {
            mate.patches = mate.patches.min(run.issued_patches()) - 1;
            mate.mind.mending = Some(0.);
        }
    }

    /// The formation closes up inside a stairwell. Keep the leader's actual floor even when the outdoor formation
    /// point lies beyond a wall.
    fn stair_walk(&mut self, run: &Run, at: usize, goal: Goal, target: Option<usize>, laden: bool, dt: f64) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let mate = &self.mates[at];
        let [x, z] = mate.at();
        let feet = mate.body.motion.height;
        let from = [x, feet, z];
        let pad = goal.pad.unwrap_or(u32::MAX);
        let [tx, tz] = if pad == mate.slot { goal.at } else { self.place(run, pad).unwrap_or(goal.at) };
        let to = [tx, goal.feet.or_else(|| self.feet(run, pad)).unwrap_or_else(|| land.height(tx, tz)), tz];
        let above = feet > land.height(x, z) + crate::land::STEP;
        if !above && !land.upstairs(to) && mate.mind.guide == Guide::EMPTY {
            return false;
        }
        let low = run.player.motion.low && !laden && target.is_none();
        let gap = hypot(&[tx - x, tz - z, to[1] - feet]);
        let pace = if laden {
            mate.soldier.carrying(LADEN)
        } else if goal.hurry {
            RUN
        } else if low {
            STOOPED
        } else {
            WALK
        };
        let mate = &mut self.mates[at];
        let slack = if goal.bent { min(goal.slack, 1.35) } else { 1.1 + at as f64 * 0.8 };
        let close = gap <= slack
            && (feet - to[1]).abs() < 0.55
            && land.sees(&run.damage, [x, feet + 1., z], [tx, to[1] + 1., tz]);
        let step = if close { 0. } else { pace * dt };
        let Some(next) = mate.mind.guide.walk(land, from, to, pad, RADIUS, step, run.t) else { return false };
        let [nx, ny, nz] = self.elbowed(run, at, next, dt);
        let mate = &mut self.mates[at];
        let walked = apart([x, z], [nx, nz]);
        mate.mind.moving = walked > 0.;
        mate.mind.steer = [nx, nz];
        mate.sprint = pace == RUN && mate.mind.moving;
        (mate.body.vx, mate.body.vz) = ((nx - x) / dt, (nz - z) / dt);
        (mate.body.x, mate.body.z) = (nx, nz);
        mate.body.motion.walk(ny, low);
        mate.body.bob += walked * 2.35;
        mate.body.y = ny + 1.61 - 0.45 * mate.body.motion.stoop();
        self.face(run, at, target.map(|id| [run.host[id].x, run.host[id].z]), walked / dt, dt);
        true
    }

    /// The same step with room for the rest of the squad, as far as the floor there leaves it.
    fn elbowed(&self, run: &Run, at: usize, next: [f64; 3], dt: f64) -> [f64; 3] {
        let Some(land) = run.land.as_deref() else { return next };
        let near = |y: f64| (next[1] - y).abs() < 1.;
        let slot = self.mates[at].slot;
        let me = (self.down.is_none() && near(run.player.motion.height)).then_some([run.player.x, run.player.z]);
        let beside = |other: &&Mate| other.slot != slot && other.up() && near(other.body.motion.height);
        let (mut x, mut z) = (next[0], next[2]);
        for other in self.mates.iter().filter(beside).map(Mate::at).chain(me) {
            let far = apart(other, [x, z]);
            if far < ELBOW {
                // Two in one place part by their own numbers.
                let turn = f64::from(slot) * 2.1;
                let [east, south] = if far > 0.01 {
                    [(x - other[0]) / far, (z - other[1]) / far]
                } else {
                    [libm::sin(turn), libm::cos(turn)]
                };
                let push = min(dt * 2.4, ELBOW - far);
                (x, z) = (x + east * push, z + south * push);
            }
        }
        let floor = land.floor_at(x, z, next[1], RADIUS);
        let fits = (floor - next[1]).abs() <= crate::land::STEP && land.clear_at(x, z, floor, RADIUS);
        if fits { [x, floor, z] } else { next }
    }

    /// A step on the way, or back from an enemy at arm's length, and the turn that goes with it.
    #[allow(clippy::too_many_arguments, reason = "one tick's circumstances, each used once")]
    fn walk(&mut self, run: &Run, at: usize, goal: Goal, foe: Option<usize>, look: bool, laden: bool, dt: f64) {
        let Some(land) = run.land.as_deref() else { return };
        let here = self.mates[at].at();
        let gap = apart(here, goal.at);
        let mind = &mut self.mates[at].mind;
        // In a fight they stand and shoot while they are near enough to where they belong.
        let slack = if foe.is_some() && !goal.bent { LEASH } else { goal.slack };
        mind.moving = gap > if mind.moving { goal.slack * 0.6 } else { slack };
        let foe = foe.map(|index| &run.host[index]);
        let far = foe.map_or(f64::INFINITY, |foe| apart(here, [foe.x, foe.z]));
        let pressed = foe.filter(|foe| foe.kind != Kind::Nest && far < BACKS && !goal.bent && gap < LEASH);
        // A gun made for close work is taken closer.
        let reach = self.mates[at].kit.reach();
        let closes = foe.filter(|_| !goal.bent && gap < LEASH * 0.8 && far > reach && far < reach + LEASH);
        let mut pace = 0.;
        let mut toward = here;
        if let Some(foe) = pressed {
            let away = max(0.01, far);
            toward = [here[0] + (here[0] - foe.x) / away * 2., here[1] + (here[1] - foe.z) / away * 2.];
            pace = GIVES;
        } else if self.mates[at].mind.moving {
            let near = apart(here, self.mates[at].mind.steer) < 0.7;
            // Nowhere yet is as good as there.
            if look || near || self.mates[at].mind.steer[0].is_nan() {
                self.mates[at].mind.steer = self.steer(run, at, goal.at);
            }
            toward = self.mates[at].mind.steer;
            let hurry = goal.hurry && gap > 2.5 && self.mates[at].mind.mending.is_none();
            pace = if laden {
                self.mates[at].soldier.carrying(LADEN)
            } else if hurry {
                RUN
            } else if run.player.motion.low && foe.is_none() {
                STOOPED
            } else if goal.bent {
                WALK
            } else {
                // They keep up with the player, and get ahead again from behind.
                clamp(hypot(&[run.player.vx, run.player.vz]) + gap * 0.5, WALK, RUN)
            };
        } else if let Some(foe) = closes {
            toward = [foe.x, foe.z];
            pace = WALK;
        }
        let low = run.player.motion.low && foe.is_none() && self.mates[at].order == Order::Follow && !laden;
        let mate = &mut self.mates[at];
        mate.sprint = pace == RUN;
        let span = apart(here, toward);
        let pace = if span < 0.05 { 0. } else { min(pace, span / dt) };
        let (east, south) = if pace > 0. {
            ((toward[0] - here[0]) / span * pace, (toward[1] - here[1]) / span * pace)
        } else {
            (0., 0.)
        };
        let grip = 1. - libm::exp(-dt * 12.);
        mate.body.vx = mix(mate.body.vx, east, grip);
        mate.body.vz = mix(mate.body.vz, south, grip);
        let (mut x, mut z) = (here[0] + mate.body.vx * dt, here[1] + mate.body.vz * dt);
        // Room for the rest of the squad, whom they never push.
        let feet = mate.body.motion.height;
        let near = |y: f64| (feet - y).abs() < 1.;
        let me = (self.down.is_none() && near(run.player.motion.height)).then_some([run.player.x, run.player.z]);
        let beside = |other: &&Mate| other.up() && near(other.body.motion.height);
        for other in self.mates.iter().filter(beside).map(Mate::at).chain(me) {
            let near = apart(other, [x, z]);
            if near > 0.01 && near < ELBOW && other != here {
                let push = min(dt * 2.4, ELBOW - near) / near;
                (x, z) = (x + (x - other[0]) * push, z + (z - other[1]) * push);
            }
        }
        let fits = |[x, z]: [f64; 2]| {
            let y = land.floor_at(x, z, feet, RADIUS);
            land.clear_at(x, z, y, RADIUS)
                && land.joins(here, [x, z])
                && (feet <= land.height(x, z) + crate::land::STEP || feet - y <= crate::land::STEP)
        };
        // Whoever something has closed on walks out of it. Anyone else goes round what is in the way, by the side they
        // last went by for as long as that serves.
        if fits(here) && !fits([x, z]) {
            let (dx, dz, side) = (x - here[0], z - here[1], self.mates[at].mind.side);
            let aside = |turn: f64| {
                let (sin, cos) = (libm::sin(turn), libm::cos(turn));
                [here[0] + dx * cos - dz * sin, here[1] + dx * sin + dz * cos]
            };
            let round = TURNS.iter().flat_map(|turn| [(side, turn * side), (-side, -turn * side)]);
            let found = round.map(|(side, turn)| (side, aside(turn))).find(|&(_, place)| fits(place));
            let (side, place) = found.unwrap_or((-side, here));
            (self.mates[at].mind.side, [x, z]) = (side, place);
        }
        let went = apart(here, [x, z]);
        let mate = &mut self.mates[at];
        mate.mind.stuck = if mate.mind.moving && went < pace * dt * 0.25 { mate.mind.stuck + dt } else { 0. };
        let speed = went / dt;
        if speed < pace * 0.2 {
            (mate.body.vx, mate.body.vz) = (mate.body.vx * 0.5, mate.body.vz * 0.5);
        }
        (mate.body.x, mate.body.z) = (x, z);
        let floor = land.floor_at(x, z, feet, RADIUS);
        let depth = run.ground_dig(x, z, floor);
        mate.body.motion.walk(floor - depth, low);
        mate.body.bob += went * 2.35;
        mate.body.y = mate.body.motion.height + 1.61 - 0.45 * mate.body.motion.stoop();
        self.face(run, at, foe.map(|foe| [foe.x, foe.z]), speed, dt);
    }

    /// They turn to the enemy, or the way they go, or stand looking out from the squad.
    fn face(&mut self, run: &Run, at: usize, foe: Option<[f64; 2]>, speed: f64, dt: f64) {
        let (place, pad) = (self.place_of(run, at), self.leader(run, at).0);
        let guard = self.heading[pad as usize] + [0.9, -0.9, core::f64::consts::PI][place.min(2)];
        let mate = &mut self.mates[at];
        let me = &mut mate.body;
        let toward = |[x, z]: [f64; 2]| libm::atan2(x - me.x, me.z - z);
        let yaw = match foe {
            Some(place) if !mate.sprint => toward(place),
            _ if speed > 0.5 => libm::atan2(me.vx, -me.vz),
            _ if run.host.iter().any(|foe| foe.status == Status::Attack) => me.yaw,
            _ => guard,
        };
        let turn = angle(yaw - me.yaw);
        let most = dt * if foe.is_some() { 9. } else { 5. };
        me.yaw = angle(me.yaw + clamp(turn, -most, most));
        if foe.is_none() {
            me.pitch = mix(me.pitch, -0.045, min(1., dt * 6.));
        }
        debug_assert!(hypot(&[me.x, me.z]).is_finite(), "a squadmate stands somewhere");
    }
}
