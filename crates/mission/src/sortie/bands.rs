//! Everyone who walks an open mission, in bands that know what any of them knows: a camp's own, who keep about it; a
//! patrol, on its way from a camp to where a soldier was; and a pack that comes for one. A band that has made a
//! soldier out hunts, looks where it last saw them, then goes back to what it was about.

use super::level::HUSK;
use super::{Exit, Job, Sortie, State, apart};
use crate::foes::navigation::RADIUS;
use crate::foes::throng::RUSH;
use crate::land::Land;
use crate::maths::{clamp, max, mix};
use crate::parts::{Action, Enemy, Player, Status};
use crate::rank::Rank;
use crate::run::Run;
use crate::tables::{FRAG_FUSE, Kind};
use alloc::vec::Vec;

mod intercept;

/// How far one makes a soldier out in plain sight, metres, and how far once its band is after one.
const SEES: f64 = 30.;
const HUNTS: f64 = 48.;
/// Reach of nearby footsteps on this floor, adjusted for the soldier when crouching.
const FEELS: f64 = 6.;
/// Seconds between two looks round.
const LOOKS: f64 = 0.2;
/// How far a shot, a frag and a strike are heard, metres.
pub(crate) const SHOT: f64 = 48.;
pub(crate) const FRAG: f64 = 65.;
const STRIKE: f64 = 95.;
/// Seconds a band goes on straight at a soldier it no longer sees, and then looks for them.
const RECALLS: f64 = 4.;
const SEARCHES: f64 = 16.;
/// From this near one goes for a soldier by itself, metres: no further than the ways to one are known (`land::LEADS`).
/// Further off it keeps to its band's trail.
const CLOSES: f64 = 38.;
/// Seconds before a band's trail is found anew, and before it is looked for again where there was none. Its end must
/// have moved so many metres, and by such a share of the way there still is.
const PLANS: f64 = 1.5;
const AGAIN: f64 = 6.;
const MOVED: f64 = 5.;
const SHARE: f64 = 0.15;
/// Whoever has no more of its trail to go this far from where that ends has lost it, metres.
const STRAYS: f64 = 12.;
/// How many points of a trail one looks at for where to join it.
const JOINS: usize = 6;
/// How near one passes a point of it: at the point itself, near by, and on its own side of the trail, metres.
const PASSES: [f64; 3] = [0.5, 2.2, 0.8];
/// How far from the squad a patrol sets out, and a pack.
const MARCH: [f64; 2] = [100., 150.];
const RAID: [f64; 2] = [46., 85.];
/// Past this no one keeps a band that is not a camp's, metres.
const GONE: f64 = 200.;
/// How much sooner a patrol comes near a camp or a job that draws them, at the way out once every job is done, and with
/// no camp left to send one.
const DRAWN: f64 = 0.5;
const LEAVING: f64 = 5.4;
/// From how far off the way out hurries them, and how near it does so in full, metres.
const LEAVES: [f64; 2] = [250., 100.];
const QUIET: f64 = 0.4;
/// Commanders further apart than this each draw patrols of their own, metres.
const PARTED: f64 = 75.;
/// How many who know of no soldier there may be besides those who do: the camps' own, and patrols on their way.
const CALM: usize = 40;

/// What one of a band is about.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Roam {
    pub(crate) band: usize,
    /// Where it is on its way to about its camp, and until when it stands.
    goal: [f64; 2],
    pub(super) rests: f64,
    /// The trail it is on, by its number, and which point of it is next.
    pub(super) trail: u32,
    leg: usize,
    /// The point it has judged the way to, and whether it can keep to its own side of the trail on it.
    judged: Option<(u32, usize)>,
    wide: bool,
    /// Seconds to its next look, and that it has not got anywhere.
    looks: f64,
    pub(crate) stuck: f64,
    /// Room and the street point where this scout left its band. Guards use only the circuit clock.
    pub(super) visit: Option<(usize, [f64; 2])>,
    pub(super) again: f64,
    pub(super) returning: bool,
}

impl Roam {
    pub(super) fn finish_visit(&mut self, again: f64) {
        self.visit = None;
        self.returning = false;
        self.stuck = 0.;
        self.trail = 0;
        self.rests = 0.;
        self.again = again;
    }

    pub(super) const fn new(band: usize) -> Self {
        Self {
            band,
            visit: None,
            again: 0.,
            returning: false,
            goal: [f64::NAN; 2],
            rests: 0.,
            trail: 0,
            leg: 0,
            judged: None,
            wide: false,
            looks: 0.,
            stuck: 0.,
        }
    }
}

/// What it does this tick: goes for the soldier as any creature does, stands, or walks to a point at a share of its
/// pace.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Lead {
    Hunt,
    Stand,
    Walk([f64; 2], f64),
    Inspect([f64; 3]),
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
    seen_height: f64,
    /// When it made one out after not knowing of any.
    pub(super) roused: f64,
    /// It came for a soldier and always knows where they are.
    pub(super) sent: bool,
    trail: Vec<[f64; 2]>,
    number: u32,
    planned: f64,
    pub(super) tries: u8,
    pub(super) rallies: f64,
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
            seen_height: 0.,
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

    /// One that has been called to a soldier, and calls no one itself.
    pub(super) fn called(at: [f64; 2], t: f64) -> Self {
        Self { sent: true, tries: u8::MAX, roused: t, ..Self::new(at) }
    }

    /// The points of its trail that one could walk straight to from where it is, of the nearest few, nearest first.
    fn joins(&self, land: &Land, at: [f64; 2]) -> Vec<usize> {
        let far = |leg: usize| apart(at, self.trail[leg]);
        let mut legs: Vec<usize> = Vec::new();
        for _ in 0..JOINS {
            legs.extend(
                (0..self.trail.len()).filter(|leg| !legs.contains(leg)).min_by(|&a, &b| far(a).total_cmp(&far(b))),
            );
        }
        legs.retain(|&leg| land.straight(at, self.trail[leg], RADIUS));
        legs
    }

    fn sight(&mut self, t: f64, body: &Player) {
        if !self.wary(t) {
            self.roused = t;
        }
        (self.seen, self.seen_at, self.seen_height) = ([body.x, body.z], t, body.motion.height);
    }

    fn hear(&mut self, t: f64, [x, y, z]: [f64; 3]) {
        if self.seen_at == t {
            return;
        }
        if !self.wary(t) {
            self.roused = t;
        }
        (self.seen, self.heard_at, self.seen_height) = ([x, z], t, y);
    }
}

impl Sortie {
    /// How many more there is room for: those who are after a soldier count first, and whoever only stands about or
    /// passes by hardly keeps them out.
    pub(super) fn room(&self, run: &Run) -> u32 {
        let (mut all, mut after) = (0, 0);
        for foe in run.host.iter().filter(|foe| foe.hp > 0. && foe.kind != Kind::Nest) {
            all += 1;
            after += usize::from(foe.roam.is_some_and(|roam| self.bands[roam.band].wary(self.t)));
        }
        let most = self.rules().most;
        most.saturating_sub(after).min((most + CALM).saturating_sub(all)) as u32
    }

    /// The `n`th of a band, there after `delay` seconds: skitterlings ahead of a husk, some of the husks Flickers.
    pub(super) fn recruit(&mut self, run: &mut Run, band: usize, [x, z]: [f64; 2], n: u32, delay: f64) {
        let rules = self.rules();
        let flicker = self.random.draw() < rules.flickers * f64::from(HUSK);
        let (kind, rank) = rules.recruit(n, self.random.draw());
        if flicker && kind == Kind::Husk {
            run.hatch_flicker(rank.max(Rank::Minor), x, z, delay);
        } else {
            run.hatch(kind, rank, x, z, delay);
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

    /// Forms a band, in the place of one long gone if there is any.
    pub(super) fn form(&mut self, band: Band) -> usize {
        let pours = self.breach.as_ref().map(|breach| breach.band);
        let gone = |&id: &usize| self.bands[id].count == 0 && Some(id) != pours;
        let id = (self.reserved()..self.bands.len()).find(gone).unwrap_or(self.bands.len());
        // Whoever still walks by the old one's trail would take the new one's for it.
        let number = self.bands.get(id).map_or(1, |old| old.number + 1);
        let band = Band { number, ..band };
        if id == self.bands.len() {
            self.bands.push(band);
        } else {
            self.bands[id] = band;
        }
        id
    }

    /// A new band of `count` about a point, as far as there is room for them.
    fn muster(&mut self, run: &mut Run, at: [f64; 2], count: u32, band: Band) {
        let id = self.form(Band { count, ..band });
        for n in 0..count.min(self.room(run)) {
            let Some(land) = run.land.as_ref() else { return };
            let spot = land.beside(&mut self.random, at, 0.5, 9.).unwrap_or(at);
            self.recruit(run, id, spot, n, 0.);
        }
    }

    /// Whether the band `foe` belongs to is after somebody.
    pub(crate) fn hunting(&self, foe: &Enemy) -> bool {
        foe.roam.is_some_and(|roam| self.bands[roam.band].hunts(self.t))
    }

    /// What one of a band does now. `roam` is what it is about, for it to keep.
    pub(crate) fn lead(&mut self, run: &Run, foe: &Enemy, roam: &mut Roam, dt: f64) -> Lead {
        let t = self.t;
        let me = &run.player;
        let at = [foe.x, foe.z];
        let far = run.near(foe.x, foe.z);
        let band = &mut self.bands[roam.band];
        roam.looks -= dt;
        if foe.hurt > 0. && foe.field_hit.is_none_or(|at| run.t - at > 0.2) {
            band.sight(t, me);
        } else if roam.looks <= 0. {
            roam.looks = LOOKS;
            let reach = if band.wary(t) { HUNTS } else { SEES } * if me.motion.low { 0.5 } else { 1. };
            let eye = [foe.x, run.soles(foe) + foe.size() * 0.75, foe.z];
            let dy = foe.lift - me.motion.height;
            let hears = FEELS * if me.motion.low { run.soldier.heard() } else { 1. };
            if far * far + dy * dy < reach * reach
                && run.land.as_ref().is_some_and(|land| land.sees(&run.damage, eye, [me.x, me.y, me.z]))
            {
                band.sight(t, me);
            } else if far < hears && dy.abs() < 1.45 && me.vx * me.vx + me.vz * me.vz > 0.16 {
                // A footstep behind a wall gives a place to inspect, never a live target.
                band.hear(t, [me.x, me.motion.height, me.z]);
            }
        }
        // Once called off the route, rejoin the band instead of resuming a stale trip after a chase.
        if roam.visit.is_some() && band.wary(t) {
            roam.finish_visit(t + SEARCHES);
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
        if band.hunts(t) && (far < CLOSES || self.quarters.owns(roam.band, self.camps.len())) {
            return Lead::Hunt;
        }
        let wary = band.wary(t);
        if wary && let Some(land) = run.land.as_ref() {
            let [x, z] = band.seen;
            // An unseen noise gives a position only once. Never follow the shooter through a wall.
            let y = land.floor_at(x, z, band.seen_height, 0.2);
            let guard = self.quarters.owns(roam.band, self.camps.len());
            let inside = y > land.height(x, z) + 0.5 || foe.lift > land.height(foe.x, foe.z) + 0.5;
            if guard || (inside && apart(at, band.seen) < CLOSES) {
                if (apart(at, band.seen) > 0.6 || (foe.lift - y).abs() > 0.5) && roam.stuck < 1.3 {
                    return Lead::Inspect([x, y, z]);
                }
                return Lead::Stand;
            }
        }
        if !wary && let Some(lead) = self.explore(run, foe, roam) {
            return lead;
        }
        if !wary && let Some(camp) = self.camps.get(roam.band) {
            let (home, radius) = ([camp.x, camp.z], camp.radius());
            if apart(at, home) < radius + 4. {
                return self.about(run, at, home, radius, roam);
            }
        }
        let band = &self.bands[roam.band];
        let Some(land) = run.land.as_deref() else { return Lead::Stand };
        let held = roam.stuck > 1.2;
        if held || roam.trail != band.number {
            // Whatever keeps it from the point it was on its way to, it does not try that one again at once.
            let kept = (held && roam.trail == band.number).then_some(roam.leg);
            let mut legs = band.joins(land, at).into_iter();
            let leg = if kept.is_some() { legs.find(|&leg| Some(leg) != kept) } else { legs.max() };
            roam.leg = leg.unwrap_or(band.trail.len());
            (roam.trail, roam.stuck, roam.judged) = (band.number, 0., None);
        }
        // Each keeps to its own side of the trail.
        let side = |n: u32| f64::from(n % 5) * 1.1 - 2.2;
        let own = |[x, z]: [f64; 2]| [x + side(foe.id), z + side(foe.id / 5)];
        while let Some(&point) = band.trail.get(roam.leg) {
            if apart(at, point) > PASSES[0] {
                if apart(at, point) >= PASSES[1] && apart(at, own(point)) >= PASSES[2] {
                    break;
                }
                // By the point itself where what comes next is round a corner.
                if band.trail.get(roam.leg + 1).is_some_and(|&next| !land.straight(at, next, RADIUS)) {
                    (roam.judged, roam.wide) = (Some((roam.trail, roam.leg)), false);
                    break;
                }
            }
            roam.leg += 1;
        }
        let Some(&point) = band.trail.get(roam.leg) else { return Lead::Stand };
        if roam.judged != Some((roam.trail, roam.leg)) {
            roam.judged = Some((roam.trail, roam.leg));
            roam.wide = land.straight(at, own(point), RADIUS);
        }
        Lead::Walk(if roam.wide { own(point) } else { point }, if wary { RUSH } else { 0.5 })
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
        // Where the first of each band is, and which point of its trail that one is on its way to.
        let mut leads: Vec<Option<([f64; 2], Option<usize>)>> = alloc::vec![None; self.bands.len()];
        let mut lost = None;
        for band in &mut self.bands {
            band.count = 0;
        }
        let mut noises = run.noises();
        if let Some(front) = run.front.as_deref_mut() {
            noises.append(&mut front.pending);
        }
        for &([x, _, z], reach) in &noises {
            if run.nearest(x, z) <= reach
                && let Some(front) = run.front.as_deref_mut()
            {
                front.noise(reach);
            }
        }
        for (index, foe) in run.host.iter().enumerate().filter(|(_, foe)| foe.hp > 0.) {
            let Some(roam) = foe.roam else { continue };
            let band = &mut self.bands[roam.band];
            if foe.hurt > 0. && foe.field_hit.is_none_or(|at| run.t - at > 0.2) {
                band.sight(t, run.body(foe.prey).unwrap_or(&run.player));
            }
            for &([x, y, z], reach) in &noises {
                if crate::maths::hypot(&[foe.x - x, foe.lift - y, foe.z - z]) >= reach {
                    continue;
                }
                band.hear(t, [x, y, z]);
            }
            if self.quarters.owns(roam.band, self.camps.len()) {
                band.count += u32::from(foe.kind != Kind::Nest);
                continue;
            }
            if foe.kind != Kind::Nest {
                band.count += 1;
                if roam.visit.is_some() && !band.wary(t) {
                    continue;
                }
                let at = [foe.x, foe.z];
                let known = (roam.trail == band.number).then_some(roam.leg);
                if known.is_some_and(|leg| leg >= band.trail.len())
                    && band.trail.last().is_some_and(|&end| apart(end, at) > STRAYS)
                {
                    lost = Some(index);
                }
                leads[roam.band].get_or_insert((at, known));
            }
        }
        // Whoever is nowhere near any more has gone.
        let camps = self.reserved();
        let gone = |foe: &Enemy| foe.roam.is_some_and(|roam| roam.band >= camps);
        let far = |foe: &Enemy| {
            apart(run.nearest_soldier([foe.x, foe.z]), [foe.x, foe.z]) >= GONE
                && !run.front.as_ref().is_some_and(|front| {
                    front.flank([foe.x, foe.z]).is_some_and(|site| apart([foe.x, foe.z], site) < 78.)
                })
        };
        let left: Vec<u32> =
            run.host.iter().filter(|foe| gone(foe) && foe.hp > 0. && far(foe)).map(|foe| foe.id).collect();
        // One who has lost its band's trail goes on as a band of its own, a tick at a time.
        if let Some(foe) = lost.map(|index| &mut run.host[index])
            && let Some(roam) = &mut foe.roam
        {
            let own =
                Band { count: 1, trail: Vec::new(), planned: -99., tries: u8::MAX, ..self.bands[roam.band].clone() };
            *roam = Roam::new(self.form(own));
        }
        run.host.retain(|foe| !left.contains(&foe.id));
        let mut planned = false;
        for (id, lead) in leads.into_iter().enumerate() {
            let Some((at, on)) = lead else { continue };
            let soldier = run.soldier_by(at);
            let me = [soldier.x, soldier.z];
            if self.bands[id].sent {
                self.bands[id].seen = me;
                self.bands[id].seen_height = soldier.motion.height;
            }
            if id >= camps && apart(at, self.bands[id].bound) < 9. {
                let next = self.bands[id].next.pop().or_else(|| self.haunt());
                self.bands[id].bound = next.unwrap_or(me);
            }
            let band = &mut self.bands[id];
            let goal = if band.wary(t) { band.seen } else { band.bound };
            let moved = max(MOVED, apart(at, goal) * SHARE);
            let settled = band.trail.last().is_some_and(|&end| apart(end, goal) < moved);
            if planned || settled || t - band.planned < PLANS {
                continue;
            }
            band.planned = t;
            planned = true;
            let Some(land) = run.land.as_deref() else { return };
            let Some(trail) = land.trail(at, goal) else {
                band.planned = t + AGAIN - PLANS;
                continue;
            };
            // Whoever is behind the first comes on by the way that one went.
            let on = on.unwrap_or(0).min(band.trail.len());
            let known = |foe: &Enemy| foe.roam.filter(|roam| roam.band == id && roam.trail == band.number);
            let behind = run.host.iter().filter_map(known).map(|roam| roam.leg).fold(on, usize::min);
            let went = band.trail[behind..on].iter().copied();
            let (before, first) = (band.number, on - behind);
            (band.trail, band.number) = (went.chain(trail).collect(), before + 1);
            for foe in &mut run.host {
                let at = [foe.x, foe.z];
                let Some(roam) = foe.roam.as_mut().filter(|roam| roam.band == id) else { continue };
                let kept = (roam.trail == before).then(|| roam.leg.min(on).saturating_sub(behind));
                let leg = band.joins(land, at).into_iter().max().or(kept).unwrap_or(first);
                (roam.leg, roam.trail) = (leg, band.number);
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
                let change = if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
                    run.front.as_ref().map_or(0, |front| front.arrival_force())
                } else {
                    0
                };
                self.muster(run, at, rules.pack.saturating_add_signed(change).max(2), Band::called(at, self.t));
            }
        }
        let scale = run.front.as_ref().map_or(1., |front| front.patrol_scale());
        if scale == 0. {
            return;
        }
        self.patrol -= dt * scale * self.pressure(run) * f64::from(run.parties(PARTED)) / rules.every;
        if self.patrol > 0. {
            return;
        }
        // With no room or no way for one, it is tried again soon.
        self.patrol = if self.room(run) >= rules.patrol() && self.march(run) { 1. } else { 0.05 };
    }

    /// How much sooner than its time the next patrol comes.
    fn pressure(&self, run: &Run) -> f64 {
        // All of it within 50 m, and none past 150.
        let draws = |x: f64, z: f64| clamp((150. - run.nearest(x, z)) / 100., 0., 1.);
        let camps = self.camps.iter().filter(|camp| camp.stirs()).map(|camp| draws(camp.x, camp.z));
        let jobs = self.jobs.iter().filter(|job| job.state == State::Running).map(|job| draws(job.x, job.z));
        let held = self
            .camps
            .iter()
            .filter(|camp| camp.cleared.is_none() && camp.holds.is_some_and(|job| self.jobs[job].state != State::Done));
        let drawn = camps.chain(jobs).chain(held.map(|camp| draws(camp.x, camp.z))).fold(0., max);
        let living = self.camps.iter().filter(|camp| camp.lives()).count() as f64;
        let all = self.camps.iter().filter(|camp| !camp.nests.is_empty()).count() as f64;
        let left = QUIET + (1. - QUIET) * living / max(1., all);
        let near = clamp((LEAVES[0] - run.nearest(self.exit.x, self.exit.z)) / (LEAVES[0] - LEAVES[1]), 0., 1.);
        let leaving = if self.exit.phase == Exit::Locked { 0. } else { near };
        (1. + DRAWN * drawn) * mix(left, LEAVING, leaving)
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
        self.muster(run, at, self.rules().patrol(), band);
        true
    }
}

/// What the player did this tick that carries, from where, and how far.
pub(crate) fn noise(run: &Run) -> Option<([f64; 3], f64)> {
    let now = |age: f64| (0.0..crate::tick::DT * 1.5).contains(&age);
    if let Some(strike) = run.support.impact.filter(|strike| now(strike.age)) {
        return Some(([strike.x, run.grade(strike.x, strike.z), strike.z], STRIKE));
    }
    if let Some(frag) = run.frag.as_ref().filter(|frag| now(frag.age - FRAG_FUSE)) {
        return Some(([frag.x, frag.y, frag.z], FRAG));
    }
    (run.action == Action::Fire && now(run.act))
        .then_some(([run.player.x, run.player.motion.height, run.player.z], SHOT))
}
