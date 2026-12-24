//! Everyone who walks an open mission, in bands that know what any of them knows: a camp's own, who keep about it; a
//! patrol, on its way from a camp to where a soldier was; and a pack that comes for one. A band that has made a
//! soldier out hunts, looks where it last saw them, then goes back to what it was about. One of a hunting band can
//! call for more, and whoever kills or staggers it first stops the call.

use super::{Exit, Job, Sortie, State, apart};
use crate::json::Writer;
use crate::maths::{clamp, max};
use crate::parts::{Action, Enemy, Status};
use crate::rank::Rank;
use crate::run::Run;
use crate::tables::{FRAG_FUSE, Kind};
use alloc::vec::Vec;

/// How far one makes a soldier out in plain sight, metres, and how far once its band is after one.
const SEES: f64 = 30.;
const HUNTS: f64 = 48.;
/// Nearer than this it needs no look.
const FEELS: f64 = 6.;
/// Seconds between two looks round.
const LOOKS: f64 = 0.2;
/// How far a shot, a frag and a strike are heard, metres.
pub(crate) const SHOT: f64 = 48.;
const FRAG: f64 = 65.;
const STRIKE: f64 = 95.;
/// Seconds a band goes on straight at a soldier it no longer sees, and then looks for them.
const RECALLS: f64 = 4.;
const SEARCHES: f64 = 16.;
/// From this near one goes for a soldier by itself, metres. Further off it keeps to its band's trail.
const CLOSES: f64 = 45.;
/// Seconds before a band's trail is found anew, and how far its end must have moved, metres.
const PLANS: f64 = 1.5;
const MOVED: f64 = 5.;
/// How far from the squad a patrol sets out, and a pack.
const MARCH: [f64; 2] = [100., 150.];
const RAID: [f64; 2] = [46., 85.];
/// Past this no one keeps a band that is not a camp's, metres.
const GONE: f64 = 200.;
/// Seconds a call takes, from it to the breach, and that all of them take to climb out.
const CALLS: f64 = 2.8;
const BREACHES: f64 = 8.;
const CLIMBS: f64 = 3.5;
/// How often one band tries to call, and the seconds from one try to the next.
const TRIES: u8 = 2;
const RALLIES: f64 = 8.;
/// How much sooner a patrol comes near a camp or a job that draws them, near the way out once every job is done, and
/// with no camp left to send one.
const DRAWN: f64 = 0.5;
const LEAVING: f64 = 3.;
const QUIET: f64 = 0.4;

/// What one of a band is about.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Roam {
    pub(crate) band: usize,
    /// Where it is on its way to about its camp, and until when it stands.
    goal: [f64; 2],
    rests: f64,
    /// The trail it is on, by its number, and which point of it is next.
    trail: u32,
    leg: usize,
    /// Seconds to its next look, and that it has not got anywhere.
    looks: f64,
    pub(crate) stuck: f64,
}

impl Roam {
    pub(super) const fn new(band: usize) -> Self {
        Self { band, goal: [f64::NAN; 2], rests: 0., trail: 0, leg: 0, looks: 0., stuck: 0. }
    }
}

/// What it does this tick: goes for the soldier as any creature does, stands, or walks to a point at a share of its
/// pace.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Lead {
    Hunt,
    Stand,
    Walk([f64; 2], f64),
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Band {
    /// How many of it are in the run.
    pub(super) count: u32,
    /// Where it goes when nothing calls it away, and where after that.
    bound: [f64; 2],
    next: Vec<[f64; 2]>,
    /// Where it last knew a soldier to be, and when it last saw or heard one. The far past where it never has.
    seen: [f64; 2],
    seen_at: f64,
    heard_at: f64,
    /// When it made one out after not knowing of any.
    roused: f64,
    /// It came for a soldier and always knows where they are.
    sent: bool,
    trail: Vec<[f64; 2]>,
    number: u32,
    planned: f64,
    tries: u8,
    rallies: f64,
}

impl Band {
    pub(super) const fn new(bound: [f64; 2]) -> Self {
        Self {
            count: 0,
            bound,
            next: Vec::new(),
            seen: bound,
            seen_at: -99.,
            heard_at: -99.,
            roused: 0.,
            sent: false,
            trail: Vec::new(),
            number: 0,
            planned: -99.,
            tries: 0,
            rallies: 0.,
        }
    }

    /// Whether it is after a soldier.
    pub(super) fn hunts(&self, t: f64) -> bool {
        self.sent || t - self.seen_at < RECALLS
    }
    /// Whether it is after one, or looks for one.
    pub(super) fn wary(&self, t: f64) -> bool {
        self.sent || t - max(self.seen_at, self.heard_at) < SEARCHES
    }

    fn sight(&mut self, t: f64, at: [f64; 2]) {
        if !self.wary(t) {
            self.roused = t;
        }
        (self.seen, self.seen_at) = (at, t);
    }
}

/// One of them calls for more: who, and the seconds until it is heard.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Call {
    id: u32,
    band: usize,
    left: f64,
}

/// Where those who heard come up, the seconds until they do, and whether they have.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Breach {
    x: f64,
    z: f64,
    left: f64,
    open: bool,
}

impl Sortie {
    /// How many more there is room for.
    pub(super) fn room(&self, run: &Run) -> u32 {
        let alive = run.host.iter().filter(|foe| foe.hp > 0. && foe.kind != Kind::Nest).count();
        self.rules().most.saturating_sub(alive) as u32
    }

    /// The `n`th of a band, there after `delay` seconds: one husk to two skitterlings, some of the husks Flickers.
    pub(super) fn recruit(&mut self, run: &mut Run, band: usize, [x, z]: [f64; 2], n: u32, delay: f64) {
        let rules = self.rules();
        let (kind, rank) = (self.random.draw(), self.random.draw());
        if !n.is_multiple_of(3) {
            let rank = if rank < rules.lessers { Rank::Lesser } else { Rank::Minor };
            run.hatch(Kind::Skitter, rank, x, z, delay);
        } else if kind < rules.flickers * 3. {
            run.hatch_flicker(if rank < rules.majors { Rank::Major } else { Rank::Minor }, x, z, delay);
        } else {
            let rank = match rank {
                roll if roll < rules.majors => Rank::Major,
                roll if roll > 1. - rules.lessers => Rank::Lesser,
                _ => Rank::Minor,
            };
            run.hatch(Kind::Husk, rank, x, z, delay);
        }
        if let Some(foe) = run.host.last_mut() {
            foe.roam = Some(Roam::new(band));
            foe.status = Status::Idle;
        }
    }

    /// Makes the last who came a Flicker, if it is not one: whether it is now one to be promoted.
    pub(super) fn champion(&mut self, run: &mut Run) -> bool {
        let Some(foe) = run.host.last_mut().filter(|foe| foe.kind == Kind::Husk) else { return false };
        let id = foe.id;
        foe.flicker.get_or_insert_with(|| crate::flicker::Flicker::new(id ^ 0xa831_f5b3, false));
        true
    }

    /// A new band of `count` about a point, in the place of one long gone if there is any.
    fn muster(&mut self, run: &mut Run, at: [f64; 2], count: u32, band: Band) -> usize {
        let id = (self.camps.len()..self.bands.len()).find(|&id| self.bands[id].count == 0).unwrap_or(self.bands.len());
        // Whoever still walks by the old one's trail would take the new one's for it.
        let number = self.bands.get(id).map_or(1, |old| old.number + 1);
        let band = Band { count, number, ..band };
        if id == self.bands.len() {
            self.bands.push(band);
        } else {
            self.bands[id] = band;
        }
        for n in 0..count.min(self.room(run)) {
            let Some(land) = run.land.as_ref() else { return id };
            let spot = land.beside(&mut self.random, at, 0.5, 6.).unwrap_or(at);
            self.recruit(run, id, spot, n, 0.);
        }
        id
    }

    /// What one of a band does now. `roam` is what it is about, for it to keep.
    pub(crate) fn lead(&mut self, run: &Run, foe: &Enemy, roam: &mut Roam, dt: f64) -> Lead {
        let t = self.t;
        let me = &run.player;
        let at = [foe.x, foe.z];
        let far = run.near(foe.x, foe.z);
        let band = &mut self.bands[roam.band];
        roam.looks -= dt;
        let mut noticed = foe.hurt > 0. || far < FEELS;
        if !noticed && roam.looks <= 0. {
            roam.looks = LOOKS;
            let reach = if band.wary(t) { HUNTS } else { SEES } * if me.motion.low { 0.5 } else { 1. };
            let eye = [foe.x, foe.lift + foe.size() * 0.75, foe.z];
            noticed = far < reach && run.land.as_ref().is_some_and(|land| land.sees(eye, [me.x, me.y, me.z]));
        }
        if noticed {
            band.sight(t, [me.x, me.z]);
        }
        // A strike, a shot and a stagger play out whatever else there is to do.
        let busy = foe.status == Status::Attack
            || foe.stagger.is_some_and(|at| run.t - at < 0.48)
            || foe.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy);
        if busy {
            return Lead::Hunt;
        }
        if self.call.is_some_and(|call| call.id == foe.id) {
            return Lead::Stand;
        }
        if band.hunts(t) && far < CLOSES {
            return Lead::Hunt;
        }
        let wary = band.wary(t);
        if !wary && let Some(camp) = self.camps.get(roam.band) {
            let (home, radius) = ([camp.x, camp.z], camp.radius());
            if apart(at, home) < radius + 4. {
                return self.about(run, at, home, radius, roam);
            }
        }
        let band = &self.bands[roam.band];
        if roam.trail != band.number {
            let mut nearest = f64::INFINITY;
            for (leg, &point) in band.trail.iter().enumerate() {
                let gap = apart(at, point);
                if gap < nearest {
                    (nearest, roam.leg) = (gap, leg);
                }
            }
            roam.trail = band.number;
        }
        if roam.stuck > 1.2 {
            (roam.stuck, roam.leg) = (0., roam.leg + 1);
        }
        while band.trail.get(roam.leg).is_some_and(|&point| apart(at, point) < 2.2) {
            roam.leg += 1;
        }
        // Each keeps to its own side of the trail.
        let side = |n: u32| f64::from(n % 3) * 1.2 - 1.2;
        band.trail.get(roam.leg).map_or(Lead::Stand, |[x, z]| {
            Lead::Walk([x + side(foe.id), z + side(foe.id / 3)], if wary { 0.95 } else { 0.5 })
        })
    }

    /// About its camp: a few steps to somewhere in plain reach, then a while there.
    fn about(&mut self, run: &Run, at: [f64; 2], home: [f64; 2], radius: f64, roam: &mut Roam) -> Lead {
        if roam.rests > self.t {
            return Lead::Stand;
        }
        if roam.stuck < 0.8 && apart(at, roam.goal) > 0.6 {
            return Lead::Walk(roam.goal, 0.4);
        }
        // Nowhere yet, or there.
        roam.stuck = 0.;
        roam.rests = self.t + 1.5 + self.random.draw() * 6.;
        let next = run.land.as_ref().and_then(|land| {
            let next = land.beside(&mut self.random, home, 1., radius)?;
            land.straight(at, next, 0.4).then_some(next)
        });
        roam.goal = next.unwrap_or(at);
        Lead::Stand
    }

    /// What each band knows, and the trail it is on. One finds its trail anew in a tick, at most.
    pub(super) fn tend_bands(&mut self, run: &mut Run) {
        let t = self.t;
        let mut leads: Vec<Option<[f64; 2]>> = alloc::vec![None; self.bands.len()];
        for band in &mut self.bands {
            band.count = 0;
        }
        let noises = run.noises();
        for foe in run.host.iter().filter(|foe| foe.hp > 0.) {
            let Some(roam) = foe.roam else { continue };
            let band = &mut self.bands[roam.band];
            if foe.hurt > 0. {
                band.sight(t, run.prey_at(foe));
            }
            for &(from, _) in noises.iter().filter(|&&(from, reach)| apart([foe.x, foe.z], from) < reach) {
                if !band.wary(t) {
                    band.roused = t;
                }
                (band.seen, band.heard_at) = (from, t);
            }
            if foe.kind != Kind::Nest {
                band.count += 1;
                leads[roam.band].get_or_insert([foe.x, foe.z]);
            }
        }
        // Whoever is nowhere near any more has gone.
        let camps = self.camps.len();
        let gone = |foe: &Enemy| foe.roam.is_some_and(|roam| roam.band >= camps);
        let far = |foe: &Enemy| apart(run.nearest_soldier([foe.x, foe.z]), [foe.x, foe.z]) >= GONE;
        let left: Vec<u32> =
            run.host.iter().filter(|foe| gone(foe) && foe.hp > 0. && far(foe)).map(|foe| foe.id).collect();
        run.host.retain(|foe| !left.contains(&foe.id));
        let mut planned = false;
        for (id, lead) in leads.into_iter().enumerate() {
            let Some(at) = lead else { continue };
            let me = run.nearest_soldier(at);
            if self.bands[id].sent {
                self.bands[id].seen = me;
            }
            if id >= camps && apart(at, self.bands[id].bound) < 9. {
                let next = self.bands[id].next.pop().or_else(|| self.haunt());
                self.bands[id].bound = next.unwrap_or(me);
            }
            let band = &mut self.bands[id];
            let goal = if band.wary(t) { band.seen } else { band.bound };
            let settled = band.trail.last().is_some_and(|&end| apart(end, goal) < MOVED);
            if planned || settled || t - band.planned < PLANS {
                continue;
            }
            band.planned = t;
            planned = true;
            if let Some(trail) = run.land.as_ref().and_then(|land| land.trail(at, goal)) {
                (band.trail, band.number) = (trail, band.number + 1);
            }
        }
    }

    /// Somewhere a patrol walks to: a camp that lives, or a job still to be done.
    fn haunt(&mut self) -> Option<[f64; 2]> {
        let camps = self.camps.iter().filter(|camp| camp.lives()).map(|camp| [camp.x, camp.z]);
        let jobs = self.jobs.iter().filter(|job| job.state != State::Done).map(|job: &Job| [job.x, job.z]);
        let haunts: Vec<_> = camps.chain(jobs).collect();
        haunts.get((self.random.draw() * haunts.len() as f64) as usize).copied()
    }

    /// The patrols and packs due.
    pub(super) fn send(&mut self, run: &mut Run, dt: f64) {
        let rules = self.rules();
        while let Some(due) = self.raids.iter().position(|&at| at <= self.t) {
            self.raids.remove(due);
            let me = run.any_commander(|| self.random.draw());
            if let Some(at) = run.cover(&mut self.random, me, RAID, None).filter(|_| self.room(run) > 0) {
                self.muster(run, at, rules.pack + 1, Band { sent: true, roused: self.t, ..Band::new(at) });
            }
        }
        self.patrol -= dt * self.pressure(run) / rules.patrol;
        if self.patrol > 0. {
            return;
        }
        // With no room or no way for one, it is tried again soon.
        self.patrol = if self.room(run) >= rules.pack && self.march(run) { 1. } else { 0.05 };
    }

    /// How much sooner than its time the next patrol comes.
    fn pressure(&self, run: &Run) -> f64 {
        // All of it within 50 m, and none past 150.
        let draws = |x: f64, z: f64| clamp((150. - run.nearest(x, z)) / 100., 0., 1.);
        let camps = self.camps.iter().filter(|camp| camp.stirs()).map(|camp| draws(camp.x, camp.z));
        let jobs = self.jobs.iter().filter(|job| job.state == State::Running).map(|job| draws(job.x, job.z));
        let drawn = camps.chain(jobs).fold(0., max);
        let living = self.camps.iter().filter(|camp| camp.lives()).count() as f64;
        let all = self.camps.iter().filter(|camp| !camp.nests.is_empty()).count() as f64;
        let left = QUIET + (1. - QUIET) * living / max(1., all);
        let leaving = self.exit.phase != Exit::Locked && run.nearest(self.exit.x, self.exit.z) < 250.;
        (1. + DRAWN * drawn) * if leaving { LEAVING } else { left }
    }

    /// A patrol from the side of a camp that lives, through where the player is now and on past them.
    fn march(&mut self, run: &mut Run) -> bool {
        let living: Vec<_> = self.camps.iter().filter(|camp| camp.lives()).map(|camp| [camp.x, camp.z]).collect();
        let from = living.get((self.random.draw() * living.len() as f64) as usize).copied();
        let me = run.any_commander(|| self.random.draw());
        let Some(at) = run.cover(&mut self.random, me, MARCH, from) else { return false };
        let me = [me[0], me[2]];
        let on = |past: f64| [me[0] + (me[0] - at[0]) * past, me[1] + (me[1] - at[1]) * past];
        // As far beyond them as it can still walk.
        let next = [0.9, 0.6, 0.3]
            .map(on)
            .into_iter()
            .find(|&[x, z]| run.land.as_ref().is_some_and(|land| land.open(x, z) && land.reaches(x, z)));
        let band = Band { next: next.into_iter().collect(), ..Band::new(me) };
        self.muster(run, at, self.rules().pack, band);
        true
    }

    /// The call being made, the breach it opens, and who calls next.
    pub(super) fn tend_calls(&mut self, run: &mut Run, dt: f64) {
        self.wait = max(0., self.wait - dt);
        if let Some(mut breach) = self.breach {
            breach.left -= dt;
            if breach.left <= 0. && !breach.open {
                breach.open = true;
                self.answer(run, [breach.x, breach.z]);
            }
            self.breach = (breach.left > -CLIMBS).then_some(breach);
        }
        if let Some(mut call) = self.call {
            call.left -= dt;
            let caller = run.host.iter().find(|foe| foe.id == call.id && foe.hp > 0.);
            let steady = caller.filter(|foe| foe.stagger.is_none_or(|at| run.t - at > 0.48));
            let Some(at) = steady.map(|foe| [foe.x, foe.z]) else {
                self.bands[call.band].rallies = self.t + RALLIES;
                self.call = None;
                return;
            };
            if call.left > 0. {
                self.call = Some(call);
                return;
            }
            self.call = None;
            self.wait = self.rules().wait;
            let spot = run.land.as_ref().and_then(|land| land.beside(&mut self.random, at, 4., 14.));
            let [x, z] = spot.unwrap_or(at);
            self.breach = Some(Breach { x, z, left: BREACHES, open: false });
            run.sound_at("alarm", x, z);
            return;
        }
        if self.wait > 0. || self.breach.is_some() || self.outcome.is_some() {
            return;
        }
        let t = self.t;
        let caller = run.host.iter().find_map(|foe| {
            let roam = foe.roam?;
            let band = &self.bands[roam.band];
            let able = foe.hp > 0. && foe.t > 0.5 && foe.kind == Kind::Husk && foe.flicker.is_none();
            let free = foe.status != Status::Attack
                && (8.0..60.).contains(&apart(run.nearest_soldier([foe.x, foe.z]), [foe.x, foe.z]));
            let due = band.hunts(t) && !band.sent && band.tries < TRIES && t > max(band.roused + 1.6, band.rallies);
            (able && free && due).then_some(Call { id: foe.id, band: roam.band, left: CALLS })
        });
        if let Some(call) = caller {
            self.bands[call.band].tries += 1;
            self.call = Some(call);
            if let Some(foe) = run.host.iter().find(|foe| foe.id == call.id) {
                let (x, z) = (foe.x, foe.z);
                run.enemy_sound("bwWindup", x, z);
            }
        }
    }

    /// Those who heard climb out one after another, and know where the soldier is.
    fn answer(&mut self, run: &mut Run, at: [f64; 2]) {
        let count = self.rules().called.min(self.room(run));
        let before = run.host.len();
        self.muster(run, at, count, Band { sent: true, tries: TRIES, roused: self.t, ..Band::new(at) });
        for (n, foe) in run.host[before..].iter_mut().enumerate() {
            foe.t = -CLIMBS * n as f64 / f64::from(count.max(1));
            foe.appearance = 0.;
        }
        run.enemy_sound("bwSlam", at[0], at[1]);
    }

    pub(super) fn write_calls(&self, out: &mut Writer<'_>) {
        if let Some(call) = self.call {
            out.open("call", "{");
            out.whole("id", call.id);
            out.number("left", call.left);
            out.number("span", CALLS);
            out.close("}");
        } else {
            out.null("call");
        }
        if let Some(breach) = self.breach {
            out.open("breach", "{");
            for (key, value) in [("x", breach.x), ("z", breach.z), ("left", breach.left), ("span", BREACHES)] {
                out.number(key, value);
            }
            out.close("}");
        } else {
            out.null("breach");
        }
    }
}

/// What the player did this tick that carries, from where, and how far.
pub(crate) fn noise(run: &Run) -> Option<([f64; 2], f64)> {
    let now = |age: f64| (0.0..crate::tick::DT * 1.5).contains(&age);
    if let Some(strike) = run.support.impact.filter(|strike| now(strike.age)) {
        return Some(([strike.x, strike.z], STRIKE));
    }
    if let Some(frag) = run.frag.as_ref().filter(|frag| now(frag.age - FRAG_FUSE)) {
        return Some(([frag.x, frag.z], FRAG));
    }
    (run.action == Action::Fire && now(run.act)).then_some(([run.player.x, run.player.z], SHOT))
}
