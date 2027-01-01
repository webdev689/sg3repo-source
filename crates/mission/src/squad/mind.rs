//! What a squadmate does from one tick to the next: where their order takes them and how they get there, when they see
//! to themselves, and whom they face. They go by the ways the creatures do, at the paces a soldier has.

use super::arms::Shot;
use super::{FRESH, Mate, Order, RISES, Squad, apart};
use crate::foes::navigation::RADIUS;
use crate::json::Writer;
use crate::land::vertical::Guide;
use crate::maths::{angle, clamp, hypot, max, min, mix};
use crate::parts::{Action, Status};
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

mod drills;
mod goals;
mod learning;
mod steer;
mod tactics;
#[cfg(test)]
mod tactics_tests;

pub(super) use learning::Trial;
use tactics::{Bound, Purpose};

pub(super) use goals::beside;

use goals::Goal;

/// Seconds they go on shooting at whatever they see once a fight has gone quiet.
pub(super) const ANGRY: f64 = 6.;
/// Seconds between two looks round, for an enemy and for the way.
const LOOKS: f64 = 0.2;
/// A soldier's paces, metres a second: at a run, at a walk, stooped, and with another over their shoulders.
const RUN: f64 = 6.25;
const WALK: f64 = 3.95;
const STOOPED: f64 = 1.84;
pub(crate) const LADEN: f64 = 2.6;
/// What they leave the rest of the squad, metres.
const ELBOW: f64 = 0.95;
/// How far aside they turn from what stands in their way, a step at a time, radians.
const TURNS: [f64; 5] = [0., 0.4, 0.8, 1.2, 1.55];
/// From this far they run to where they are wanted, and in a fight they stand and shoot up to this far from it.
const RUNS: f64 = 8.;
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
    /// Last clear mark from a Panther's roof, including a soldier in reserve or a hostile vehicle.
    pub(super) roof: Option<[f64; 3]>,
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
    /// How far they have walked with a hull in their way, metres, and whether they squeeze by it.
    rounds: f64,
    squeezes: bool,
    /// A short move to clear a warning, step out of a firing line or break contact to treat a wound.
    bound: Option<Bound>,
    /// Seconds into a Medpatch.
    mending: Option<f64>,
    patch_grade: u32,
    /// The nearest they have been to whoever they are sent to, metres: straight there, and by the way they go. And the
    /// seconds since they got any nearer by either.
    nearest: [f64; 2],
    pub(super) balked: f64,
    /// One short response to being pinned upon dispatch, never renewed by another hit.
    pub(super) first: Option<(crate::soldier::Response, f64)>,
}

impl Mind {
    pub(super) const fn new(slot: u32) -> Self {
        Self {
            // They do not all look at once.
            looks: LOOKS * slot as f64 / 4.,
            target: None,
            roof: None,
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
            rounds: 0.,
            squeezes: false,
            bound: None,
            mending: None,
            patch_grade: 0,
            nearest: [f64::INFINITY; 2],
            balked: 0.,
            first: None,
        }
    }

    /// Off to somewhere else: whatever they had in mind for the last place is gone.
    pub(super) fn forget(&mut self) {
        (self.moving, self.steer, self.planned) = (false, [f64::NAN; 2], -99.);
        self.guide = Guide::EMPTY;
        self.bound = None;
        self.first = None;
        self.trail.clear();
        (self.nearest, self.balked) = ([f64::INFINITY; 2], 0.);
    }

    /// How far their trail still goes on from where they are, metres: endless where they follow none.
    pub(super) fn left(&self, from: [f64; 2]) -> f64 {
        let rest = self.trail.get(self.leg..).unwrap_or_default();
        let legs = rest.windows(2).map(|leg| apart(leg[0], leg[1])).sum::<f64>();
        rest.first().map_or(f64::INFINITY, |&next| apart(from, next) + legs)
    }

    /// A tick on their way to somebody who is still so far off, straight there and by the way.
    pub(super) fn nears(&mut self, gaps: [f64; 2]) {
        self.balked += crate::tick::DT;
        for (gap, nearest) in gaps.into_iter().zip(&mut self.nearest) {
            if gap < *nearest - NEARER {
                (*nearest, self.balked) = (gap, 0.);
            }
        }
    }

    pub(super) fn can_spot(&self) -> bool {
        self.mending.is_none() && self.falling == 0. && self.bound.is_none_or(|step| step.why != Purpose::Dodge)
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        match self.mending {
            Some(age) => {
                out.number("mending", age);
                if self.patch_grade > 0 {
                    out.whole("patchGrade", self.patch_grade);
                }
            }
            None => out.null("mending"),
        }
        out.unseen(|out| {
            match self.target {
                Some(id) => out.whole("target", id),
                None => out.null("target"),
            }
            if let Some(at) = self.roof {
                out.list("roof", &at);
            }
            if let Some(step) = self.bound {
                out.list("bound", &step.to);
                out.number("boundUntil", step.until);
                out.whole("purpose", step.why as u32);
            }
            out.number("steerX", self.steer[0]);
            out.number("steerZ", self.steer[1]);
            out.number("rests", self.rests);
            out.number("nearest", self.nearest[0]);
            out.number("nearestWay", self.nearest[1]);
            out.number("balked", self.balked);
            if let Some((first, until)) = self.first {
                out.whole("first", first as u32);
                out.number("firstUntil", until);
            }
        });
    }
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
    /// Where squadmates stand stopped on their way to somebody who is down, to the player who called them back, or out
    /// once the way out `closes`. A crowd slides about at a gate and never stands, so then it is whoever walks.
    pub(crate) fn stopped(&self, closes: bool) -> impl Iterator<Item = [f64; 2]> {
        let late = |mate: &Mate| mate.mind.stuck > STOPPED && (mate.errand.is_some() || mate.order == Order::Regroup);
        let stands = move |mate: &&Mate| closes && mate.mind.moving || late(mate);
        self.mates.iter().filter(|mate| mate.up() && !self.played(mate)).filter(stands).map(Mate::at)
    }

    /// Their tick: what they do with their hands, where they go, whom they face, and the round they fire if they do.
    pub(super) fn think(&mut self, run: &mut Run, at: usize, door: Option<[f64; 2]>, dt: f64) -> Option<Shot> {
        let mate = &mut self.mates[at];
        mate.handle();
        // A stair guide can take over during a dodge. Its clock still runs while ground steering is idle.
        mate.mind.bound = mate.mind.bound.filter(|step| run.t < step.until);
        // Down on one knee over somebody, or getting up themselves, they do nothing else.
        if self.busy(self.mates[at].slot) || run.t < self.mates[at].fresh - FRESH + RISES {
            let mate = &mut self.mates[at];
            (mate.body.vx, mate.body.vz, mate.sprint, mate.aim) = (0., 0., false, 0.);
            mate.mind.moving = false;
            return None;
        }
        let laden = self.carries(self.mates[at].slot);
        let look = {
            let mate = &mut self.mates[at];
            let mind = &mut mate.mind;
            // A command forces an immediate look. Restore staggered scans on the next cycle.
            let forced = mind.looks == 0.;
            mind.looks -= dt;
            let look = mind.looks <= 0.;
            if look {
                mind.looks += if forced { LOOKS * (1. - f64::from(mate.slot) / 4.) } else { LOOKS };
            }
            look
        };
        if look {
            self.mates[at].focus = self.mates[at].focus.filter(|&(id, until)| {
                run.t < until && run.host.iter().any(|foe| foe.id == id && foe.hp > 0. && foe.ordeal.gone.is_none())
            });
            let target = if laden { None } else { self.pick(run, at) };
            let mind = &mut self.mates[at].mind;
            let id = target.map(|index| run.host[index].id);
            if id != mind.target {
                (mind.target, mind.aimed, mind.pull) = (id, 0., 0);
            }
        }
        let mind = &mut self.mates[at].mind;
        let target =
            mind.target.and_then(|id| run.host.iter().position(|foe| foe.id == id && super::arms::exposed(foe)));
        if mind.target.is_some() && target.is_none() {
            (mind.target, mind.aimed, mind.pull) = (None, 0., 0);
        }
        // One begun before the lift is finished under the load.
        if !laden || self.mates[at].mind.mending.is_some() {
            self.mend(run, at, target, dt);
        }
        if self.change_magazine(run, at, target, laden) {
            self.mates[at].reload();
        }
        // A disconnect or a dismount can hand us a soldier already beyond the line. Take the
        // return route immediately, even under fire. A hold order there resumes on safe ground.
        let here = self.mates[at].at();
        let goal = if let Some(back) = run.land.as_ref().and_then(|land| land.return_target(here)) {
            self.mates[at].mind.steer = back;
            Goal { pad: None, at: back, slack: 0.1, hurry: true, bent: true, feet: None }
        } else {
            let mut goal = self.goal(run, at, door);
            if let Some(back) = run.land.as_ref().and_then(|land| land.return_target(goal.at)) {
                (goal.pad, goal.at, goal.feet) = (None, back, None);
                let mate = &mut self.mates[at];
                if matches!(mate.order, Order::Hold(_)) {
                    mate.order = Order::Hold([here[0], mate.body.motion.height, here[1]]);
                }
            }
            goal
        };
        if run.held_slot(self.mates[at].slot) {
            let mate = &mut self.mates[at];
            (mate.body.vx, mate.body.vz, mate.sprint) = (0., 0., false);
            mate.mind.moving = false;
        } else if !self.stair_walk(run, at, goal, target, laden, dt) {
            self.walk(run, at, goal, target, look, laden, dt);
        }
        let mate = &mut self.mates[at];
        let free = mate.mind.mending.is_none() && !laden && !mate.sprint;
        if free
            && mate.soldier.role.is_some()
            && target.is_none()
            && door.is_none()
            && mate.action == Action::Idle
            && !mate.body.motion.climbing()
        {
            run.with_operation(|mission, run| {
                mission.finds_mut().gather(run, &mate.body, mate.slot as usize, look, dt)
            });
        }
        let raised = target.is_some() && free && mate.action != Action::Reload;
        mate.aim = mix(mate.aim, f64::from(u8::from(raised)), 1. - libm::exp(-dt * 12.));
        match target {
            Some(index) if free => self.engage(run, at, index, dt),
            _ => {
                mate.mind.aimed = 0.;
                None
            }
        }
    }

    /// A Medpatch, once they are hurt and have a moment, or cannot wait for one.
    pub(super) fn mend(&mut self, run: &mut Run, at: usize, target: Option<usize>, dt: f64) {
        let mate = &mut self.mates[at];
        let pad = mate.slot as usize;
        let grade = self.grades[self.owners[pad]];
        if let Some(age) = mate.mind.mending {
            let grade = mate.mind.patch_grade;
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
        if due && mate.soldier.medkit() && mate.action == Action::Idle {
            let issue = run.operation.as_ref().and_then(|mission| mission.finds().issue(pad));
            let tier = if mate.patches > 0 {
                mate.patches = mate.patches.min(run.slot_patches(pad)) - 1;
                issue.map_or(grade, |supplies| supplies.patch)
            } else if let Some(spare) = run.operation.as_mut().and_then(|mission| mission.finds_mut().spare_patch(pad))
            {
                spare
            } else {
                return;
            };
            mate.mind.patch_grade = tier;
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
        let low = mate.soldier.role.is_none() && run.player.motion.low && !laden && target.is_none();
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
        if land.past(nx, nz).is_some() && land.past(x, z).is_none() {
            return false;
        }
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
        self.face(run, at, target.map(|id| self.facing(run, at, &run.host[id])), walked / dt, dt);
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
        let visiting = self.mates[at].soldier.role.is_some();
        let stoop = !visiting && run.player.motion.low && foe.is_none();
        let step = self.bounds(run, at, goal, foe, look, laden);
        let mind = &mut self.mates[at].mind;
        // In a fight they stand and shoot while they are near enough to where they belong.
        let skirmish = !goal.bent && !goal.hurry;
        let slack = if foe.is_some() && skirmish { LEASH } else { goal.slack };
        mind.moving = gap > if mind.moving { goal.slack * 0.6 } else { slack };
        let foe = foe.map(|index| &run.host[index]);
        let far = foe.map_or(f64::INFINITY, |foe| apart(here, [foe.x, foe.z]));
        let pressed = foe.filter(|foe| foe.kind != Kind::Nest && far < BACKS && skirmish && gap < LEASH);
        // A gun made for close work is taken closer.
        let reach = self.mates[at].kit.reach();
        let closes = foe.filter(|_| skirmish && gap < LEASH * 0.8 && far > reach && far < reach + LEASH);
        let mut pace = 0.;
        let mut toward = here;
        if let Some(step) = step {
            toward = step.to;
            if apart(here, toward) > 0.28 {
                pace = if step.why == Purpose::Dodge { RUN } else { WALK };
            }
        } else if let Some(foe) = pressed {
            let away = max(0.01, far);
            toward = [here[0] + (here[0] - foe.x) / away * 2., here[1] + (here[1] - foe.z) / away * 2.];
            pace = GIVES;
        } else if self.mates[at].mind.moving {
            let near = apart(here, self.mates[at].mind.steer) < 0.7;
            // Nowhere yet is as good as there.
            if look || near || self.mates[at].mind.steer[0].is_nan() {
                self.mates[at].mind.steer = self.steer(run, at, goal.at);
            }
            toward = run.round_works(here, self.mates[at].mind.steer, self.mates[at].body.motion.height);
            let hurry = goal.hurry && gap > 2.5 && self.mates[at].mind.mending.is_none();
            pace = if laden {
                self.mates[at].soldier.carrying(LADEN)
            } else if hurry {
                RUN
            } else if stoop {
                STOOPED
            } else if visiting || goal.bent {
                WALK
            } else {
                // They keep up with the player, and get ahead again from behind.
                clamp(hypot(&[run.player.vx, run.player.vz]) + gap * 0.5, WALK, RUN)
            };
        } else if let Some(foe) = closes {
            toward = [foe.x, foe.z];
            pace = WALK;
        }
        let low = step.is_some_and(|step| step.why == Purpose::Cover && pace == 0.)
            || stoop && self.mates[at].order == Order::Follow && !laden;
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
        // Whoever is at a hull's side already, or finds no way round it, gets by it as anybody on foot does.
        let hulled = |[x, z]: [f64; 2]| run.hulled([x, z], land.floor_at(x, z, feet, RADIUS));
        let mind = &self.mates[at].mind;
        let squeezes = mind.squeezes || mind.stuck > 1. || hulled(here);
        let fits = |[x, z]: [f64; 2]| {
            let y = land.floor_at(x, z, feet, RADIUS);
            land.clear_at(x, z, y, RADIUS)
                && land.joins(here, [x, z])
                && land.steps([here[0], feet, here[1]], [x, y, z])
                && (squeezes || !hulled([x, z]))
                && !run.crosses_works(here, [x, z], feet)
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
        // Momentum, elbow room and backing off an enemy must not walk an autonomous soldier
        // across the line. A soldier already out can still skirt an obstacle on the way back.
        if land.past(x, z).is_some() && land.past(here[0], here[1]).is_none() {
            [x, z] = here;
        }
        let went = apart(here, [x, z]);
        let mate = &mut self.mates[at];
        mate.mind.rounds = if mate.mind.moving { mate.mind.rounds + went } else { 0. };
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
        self.face(run, at, foe.map(|foe| self.facing(run, at, foe)), speed, dt);
    }

    /// They turn to the enemy, or the way they go, or stand looking out from the squad.
    fn face(&mut self, run: &Run, at: usize, foe: Option<[f64; 2]>, speed: f64, dt: f64) {
        let guard = if self.mates[at].soldier.role.is_some() {
            // Keep watching their own approach when the player changes direction.
            self.mates[at].body.yaw
        } else {
            let (place, pad) = (self.place_of(run, at), self.leader(run, at).0);
            self.heading[pad as usize] + [0.9, -0.9, core::f64::consts::PI][place.min(2)]
        };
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
