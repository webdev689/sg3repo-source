//! What one soldier of either army does: runs with his section by its road, fights from place to place on the way with
//! whatever cover there is, and holds the post once he is there. The two armies fire on each other by chance, which is
//! theirs alone. At the squad an enemy aims as every rifleman does, with the whole warning (`faction.rs`).

use super::post::CIRCLE;
use super::{Conquest, Side, apart, fighting_distance};
use crate::faction::{MUZZLE, RADIUS, Rifle, SPACING};
use crate::land::Land;
use crate::maths::{hypot, max, min, unit};
use crate::operation::Operation;
use crate::parts::{Enemy, Status};
use crate::rank::Class;
use crate::run::Run;
use rules::recovery::REACH;

/// A soldier's run, metres a second, and what a hurt leg leaves of it.
const PACE: f64 = 4.5;
const LIMP: f64 = 1.7;
/// Seconds between two looks round.
const LOOKS: f64 = 0.22;
/// How many times as far off as the soldier he is shooting at one of the squad may be to be aimed at instead.
const PREFERS: f64 = 2.;
/// He keeps the one he shoots at until another is this much nearer.
const KEEPS: f64 = 0.7;
/// How far he goes from one place to the next in a fight, and the seconds he stays at each, metres and seconds.
const BOUND: [f64; 2] = [3.5, 9.];
const STAYS: [f64; 2] = [1.6, 3.2];
/// Seconds he stands at a place of a post nobody is fighting for.
const GUARDS: [f64; 2] = [3., 7.];
/// How many places he looks at for the next.
const PLACES: usize = 6;
/// How deep a crater is before he fights from it, and how far he runs to one, metres.
const DEEP: f64 = 0.8;
const DASH: f64 = 15.;
/// How a round of one army finds a soldier of the other: how often on the move and in the open at arm's length, what
/// is left of that behind cover, at a runner and at somebody's medic, and the health it takes, by class.
const LUCK: f64 = 0.24;
const COVERED: f64 = 0.45;
const RUNNING: f64 = 0.7;
const MEDIC: f64 = 0.3;
const fn round(class: Class) -> f64 {
    match class {
        Class::Light => 0.75,
        Class::Heavy => 0.55,
        Class::Scout => 3.,
    }
}
/// How far aside he turns from what stands in his way, a step at a time, radians.
const TURNS: [f64; 5] = [0., 0.45, 0.9, 1.35, 1.8];
/// Where he is hit, from his soles.
const CHEST: f64 = 1.2;
/// How far before somebody on the ground he stops to see to them, metres, and how much quicker he is on his way.
const KNEELS: f64 = 1.4;
const HURRIES: f64 = 1.35;
/// How long he has to get there: for a walk with nothing in its way as many times over, and seconds more. Then, or
/// where there is no way to them from anyone, he is brought down beside them, this many metres off.
const ALLOWS: f64 = 1.5;
const LATE: f64 = 6.;
const DROPS: [f64; 2] = [2.5, 6.];
const CROUCH: f64 = 0.55;
/// What having to climb on the way to a place takes off its worth, and the seconds he is held up by something before
/// he goes over it.
const CLIMBS: f64 = 0.3;
const HELD: f64 = 0.3;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct March {
    side: Side,
    pub(super) section: usize,
    /// The soldier of the other army he shoots at, by number, and how far off they are.
    mark: Option<u32>,
    gap: f64,
    /// Where he last looked and saw one of the squad.
    squad: Option<[f64; 2]>,
    looks: f64,
    /// The place he is at or on his way to in a fight or about a post, and until when he stays.
    spot: Option<[f64; 2]>,
    rests: f64,
    /// Seconds he has not got anywhere, and the side he goes round things by.
    stuck: f64,
    turn: f64,
    /// Whether his side has counted him among the fallen.
    counted: bool,
    /// When he is pulled out, once his side has lost.
    leaves: Option<f64>,
    /// Whom of the squad he goes to bring back, by pad.
    pub(super) patient: Option<u32>,
    /// Whether his hands are on them, and when he has been too long about getting there.
    tends: bool,
    late: f64,
}

impl March {
    pub(super) fn new(side: Side, section: usize, id: u32) -> Self {
        Self {
            side,
            section,
            mark: None,
            gap: f64::INFINITY,
            squad: None,
            // They do not all look at once.
            looks: LOOKS * f64::from(id % 8) / 8.,
            spot: None,
            rests: 0.,
            stuck: 0.,
            turn: if id.is_multiple_of(2) { 1. } else { -1. },
            counted: false,
            leaves: None,
            patient: None,
            tends: false,
            late: 0.,
        }
    }

    /// Whether one of the squad `far` metres off is who he goes for, whoever else there is.
    pub(crate) fn prefers(&self, far: f64) -> bool {
        far < self.gap * PREFERS
    }

    /// What he has just seen of the squad.
    pub(crate) fn saw(&mut self, at: Option<[f64; 2]>) {
        self.squad = at;
    }

    /// True once, for one who has fallen.
    pub(super) fn falls(&mut self) -> bool {
        !core::mem::replace(&mut self.counted, true)
    }

    pub(crate) const fn tends(&self) -> bool {
        self.tends
    }

    pub(super) fn pull_out(&mut self, at: f64) {
        self.leaves = Some(at);
    }
}

impl Conquest {
    /// The squad's side's soldiers, as `pursue` has the enemy's, and whoever of the enemy's is pulled out.
    pub(super) fn friends_act(&mut self, run: &mut Run, dt: f64) {
        for index in 0..self.friends.len() {
            let mut foe = self.friends[index].clone();
            foe.t += dt;
            foe.age += dt;
            foe.hurt = max(0., foe.hurt - dt);
            run.advance_injury(&mut foe);
            let climbs = run.scale(&mut foe, dt);
            foe.appearance = if foe.t < 0. { 0. } else { unit(foe.appearance + dt * 3.6) };
            if foe.hp > 0.
                && foe.t >= 0.
                && !climbs
                && let Some(mut gun) = foe.rifle
            {
                foe.cool -= dt;
                gun.suppressed = max(if foe.hurt > 0. { 0.5 } else { 0. }, gun.suppressed - dt);
                if !run.reloads(&foe, &mut gun, dt) {
                    self.advance(run, &mut foe, &mut gun, dt);
                }
                foe.rifle = Some(gun);
            }
            self.friends[index] = foe;
        }
        crate::operation::bury(&mut self.friends);
        let now = self.t;
        let gone = |foe: &Enemy| foe.hp > 0. && foe.march.and_then(|march| march.leaves).is_some_and(|at| at <= now);
        while let Some(index) = run.host.iter().position(gone) {
            let foe = run.host.remove(index);
            run.burst([foe.x, foe.lift + 1., foe.z], "#9fd8ff", 14, 3.2);
            run.sound_at("arrive", foe.x, foe.z);
        }
    }

    /// A soldier's tick when he is not aiming at the squad.
    fn advance(&mut self, run: &mut Run, foe: &mut Enemy, gun: &mut Rifle, dt: f64) {
        let (Some(mut march), Some(land)) = (foe.march, run.land.as_deref()) else { return };
        march.looks -= dt;
        if march.looks <= 0. {
            march.looks += LOOKS;
            self.look(run, land, foe, gun.class, &mut march);
            self.place(run, land, foe, &mut march);
        }
        if !self.walk(run, land, foe, gun, &mut march, dt) {
            self.skirmish(run, foe, gun, march);
        }
        foe.march = Some(march);
    }

    /// Whom of the other army he shoots at: the nearest he can see.
    fn look(&self, run: &Run, land: &Land, foe: &Enemy, class: Class, march: &mut March) {
        let sight = class.issue().sight;
        let mut near = [(sight, None); 3];
        for other in self.soldiers(run, march.side.other()) {
            let far = fighting_distance(land, foe, other);
            let gap = far * if march.mark == Some(other.id) { KEEPS } else { 1. };
            if let Some(at) = near.iter().position(|&(far, _)| gap < far) {
                near[at..].rotate_right(1);
                near[at] = (gap, Some(other));
            }
        }
        let eye = [foe.x, run.soles(foe) + MUZZLE, foe.z];
        let seen = near.iter().filter_map(|&(_, other)| other).find(|other| {
            // Whoever comes down is not there yet.
            land.sees(&run.damage, eye, [other.x, run.soles(other) + CHEST, other.z])
        });
        (march.mark, march.gap) =
            seen.map_or((None, f64::INFINITY), |other| (Some(other.id), fighting_distance(land, foe, other)));
    }

    /// Where he goes next: from place to place in a fight, about the post he holds, or on by the road.
    fn place(&mut self, run: &Run, land: &Land, foe: &Enemy, march: &mut March) {
        let at = [foe.x, foe.z];
        let (road, post, near) = self.bound(march.side, march.section);
        let there = apart(at, post) < near;
        if march.stuck > 0.7 {
            (march.stuck, march.spot, march.turn) = (0., None, -march.turn);
        }
        if march.patient.is_some() {
            march.spot = None;
            return;
        }
        let mark = march.mark.and_then(|id| self.soldiers(run, march.side.other()).find(|other| other.id == id));
        let against = mark.map(|other| [other.x, other.z]).or(march.squad);
        let stands = march.spot.is_none_or(|spot| apart(at, spot) < 0.6);
        if stands && (march.spot.is_none() || self.t > march.rests) {
            let stays =
                |random: &mut crate::maths::Random, [least, most]: [f64; 2]| least + (most - least) * random.draw();
            if let Some(against) = against {
                let spot = self.bounds(run, land, foe, against, (road, post, there), march.side).unwrap_or(at);
                march.spot = Some(spot);
                march.rests = self.t + apart(at, spot) / PACE + stays(&mut self.random, STAYS);
            } else if there {
                let spot = land.beside(&mut self.random, post, 1., near * 0.9).filter(|&to| land.straight(at, to, 0.4));
                march.spot = Some(spot.unwrap_or(at));
                march.rests = self.t + spot.map_or(0., |to| apart(at, to)) / PACE + stays(&mut self.random, GUARDS);
            }
        }
        if against.is_none() && !there {
            march.spot = None;
        }
    }

    /// The best of a few places a short run off: nearer to where he is bound, out of the enemy's way but not out of
    /// his own sight of them, and with room.
    fn bounds(
        &mut self,
        run: &Run,
        land: &Land,
        foe: &Enemy,
        against: [f64; 2],
        (road, post, there): (usize, [f64; 2], bool),
        side: Side,
    ) -> Option<[f64; 2]> {
        let at = [foe.x, foe.z];
        let ahead = if there { None } else { land.along_road(&self.roads[road], at) }.unwrap_or(post);
        let forward = libm::atan2(ahead[0] - at[0], ahead[1] - at[1]);
        let ground = |[x, z]: [f64; 2]| land.height(x, z) - run.crater_depth(x, z);
        let muzzle = [against[0], ground(against) + MUZZLE, against[1]];
        let mut best = (f64::NEG_INFINITY, None);
        let holes = Self::holes(run, at, against, there.then_some(post));
        for nth in 0..PLACES + holes.len() {
            let (turn, out) = (self.random.draw() - 0.5, BOUND[0] + (BOUND[1] - BOUND[0]) * self.random.draw());
            let (spot, aside) = if let Some(&hole) = nth.checked_sub(PLACES).and_then(|nth| holes.get(nth)) {
                let Some(spot) = hole else { continue };
                (spot, libm::atan2(spot[0] - at[0], spot[1] - at[1]) - forward)
            } else if there {
                let bearing = turn * core::f64::consts::TAU;
                let out = CIRCLE * 0.85 * (out / BOUND[1]);
                ([post[0] + out * libm::sin(bearing), post[1] + out * libm::cos(bearing)], 0.)
            } else {
                let aside = turn * 2.4;
                ([at[0] + out * libm::sin(forward + aside), at[1] + out * libm::cos(forward + aside)], aside)
            };
            if !land.free(spot[0], spot[1], 0.4) || !land.reaches(spot[0], spot[1]) {
                continue;
            }
            // Over a wall or a crate too, where he can climb it.
            let straight = land.straight(at, spot, 0.4);
            if !straight && !run.over(at, foe.lift, spot) {
                continue;
            }
            let ground = ground(spot);
            let covered = !land.sees(&run.damage, muzzle, [spot[0], ground + CROUCH, spot[1]]);
            let sees = land.sees(&run.damage, [spot[0], ground + MUZZLE, spot[1]], muzzle);
            let taken = self.soldiers(run, side).any(|other| {
                let march = other.march.and_then(|march| march.spot).unwrap_or([other.x, other.z]);
                apart(march, spot) < SPACING * 1.4
            });
            let worth = self.random.draw() * 0.3
                + if there { 0. } else { 0.6 * libm::cos(aside) }
                + if covered { 0.8 } else { 0. }
                + if sees { 0.5 } else { 0. }
                - if straight { 0. } else { CLIMBS }
                - if apart(spot, against) < 6. { 0.9 } else { 0. }
                - if taken { 0.7 } else { 0. };
            if worth > best.0 {
                best = (worth, Some(spot));
            }
        }
        best.1
    }

    /// Behind the near edge of each of the two nearest craters deep enough to fight from, in reach of a dash, and
    /// inside the circle he holds if he is there.
    fn holes(run: &Run, at: [f64; 2], against: [f64; 2], held: Option<[f64; 2]>) -> [Option<[f64; 2]>; 2] {
        let mut best = [(DASH, None); 2];
        for pit in run.damage.craters().iter().filter(|pit| pit.depth > DEEP && pit.to.is_none()) {
            let far = max(0.1, apart([pit.x, pit.z], against));
            let edge = pit.radius * 0.62 / far;
            let spot = [pit.x + (against[0] - pit.x) * edge, pit.z + (against[1] - pit.z) * edge];
            let gap = apart(at, spot);
            if gap < 1. || held.is_some_and(|post| apart(post, spot) > CIRCLE * 0.85) {
                continue;
            }
            if let Some(nth) = best.iter().position(|&(near, _)| gap < near) {
                best[nth..].rotate_right(1);
                best[nth] = (gap, Some(spot));
            }
        }
        best.map(|(_, spot)| spot)
    }

    /// A step on his way. False where he stands.
    fn walk(&self, run: &Run, land: &Land, foe: &mut Enemy, gun: &mut Rifle, march: &mut March, dt: f64) -> bool {
        let at = [foe.x, foe.z];
        let (road, post, _) = self.bound(march.side, march.section);
        let patient = march.patient.and_then(|slot| run.lies(slot).map(|lies| (slot, lies)));
        march.tends = false;
        let haste = if patient.is_some() { HURRIES } else { 1. };
        let pace = if foe.fallout.limping() { LIMP } else { PACE * gun.class.issue().pace } * haste * dt;
        if self.outcome.is_none() && land.stairs().next().is_some() {
            let (slot, to) = if let Some((slot, [x, z])) = patient {
                (slot, [x, run.body(slot).map_or_else(|| land.height(x, z), |body| body.motion.height), z])
            } else if let Some(other) =
                march.mark.and_then(|id| self.soldiers(run, march.side.other()).find(|other| other.id == id))
            {
                (u32::MAX, [other.x, other.lift, other.z])
            } else {
                (u32::MAX, [post[0], land.height(post[0], post[1]), post[1]])
            };
            let gap = hypot(&[foe.x - to[0], foe.lift - to[1], foe.z - to[2]]);
            let near = patient.is_some() && gap < REACH * 0.95 && (foe.lift - to[1]).abs() < 0.9;
            let holds = near || march.mark.is_some() && patient.is_none() && gap <= gun.class.issue().range;
            if run.stair_step(foe, gun, to, slot, if holds { 0. } else { pace }) {
                march.stuck = 0.;
                march.tends = near;
                return near || !holds;
            }
        }
        let to_them = match patient {
            Some((slot, lies)) => {
                // He stops where they can see him, if there is room, and stays there however they turn.
                let front = run.before(slot, lies, KNEELS).filter(|&to| land.straight(lies, to, RADIUS));
                let (gap, stops) = (apart(at, lies), front.is_none_or(|to| apart(at, to) < 0.3));
                if gap < REACH * 0.95
                    && (stops || foe.status == Status::Idle)
                    && run.body(slot).is_some_and(|body| (foe.lift - body.motion.height).abs() < 1.)
                {
                    gun.facing = libm::atan2(lies[0] - at[0], at[1] - lies[1]);
                    foe.status = Status::Idle;
                    march.tends = true;
                    return true;
                }
                let by = front.unwrap_or(lies);
                if land.straight(at, by, RADIUS) { Some(by) } else { land.way_to(slot, at) }
            }
            None => None,
        };
        let toward = match march.spot.or(to_them) {
            Some(to) => to,
            // Each keeps to his own side of the road, where it is wide enough.
            None => {
                let [x, z] = land.along_road(&self.roads[road], at).unwrap_or(post);
                let (side, gap) = (f64::from(foe.id % 5) * 0.8 - 1.6, max(0.01, apart(at, [x, z])));
                let aside = [x - (z - at[1]) / gap * side, z + (x - at[0]) / gap * side];
                if land.straight(at, aside, RADIUS) { aside } else { [x, z] }
            }
        };
        let span = apart(at, toward);
        if march.spot.is_some() && span < 0.5 || self.outcome.is_some() {
            if foe.status != Status::Idle {
                (foe.status, foe.age) = (Status::Idle, 0.);
            }
            return false;
        }
        let (mut dx, mut dz) = ((toward[0] - at[0]) / max(0.01, span), (toward[1] - at[1]) / max(0.01, span));
        // A shoulder's width for whoever runs beside him, and for the squad.
        let squad = if patient.is_some() { [f64::MAX; 2] } else { run.nearest_soldier(at) };
        let beside = self.soldiers(run, march.side).filter(|other| other.id != foe.id).map(|other| [other.x, other.z]);
        for [x, z] in beside.chain([squad]) {
            let (ax, az) = (at[0] - x, at[1] - z);
            let gap = hypot(&[ax, az]);
            if gap < SPACING {
                let push = 1.5 * (SPACING - gap) / max(0.05, gap);
                (dx, dz) = (dx + ax * push, dz + az * push);
            }
        }
        let step = min(pace, span) / max(0.01, hypot(&[dx, dz]));
        // Whoever something was put down on gets out from under it.
        let (caught, perched) = (!land.free(at[0], at[1], RADIUS), run.perched(foe));
        let feet = foe.lift;
        let free = |turn: f64| {
            let (sin, cos) = (libm::sin(turn), libm::cos(turn));
            let to = [at[0] + (dx * cos - dz * sin) * step, at[1] + (dx * sin + dz * cos) * step];
            let lift = if perched {
                run.tread(feet, to[0], to[1])
            } else {
                (caught || land.free(to[0], to[1], RADIUS)).then(|| land.height(to[0], to[1]))
            };
            lift.filter(|_| Self::off_hulls(run, to)).map(|lift| (to, lift))
        };
        // Straight over what is before the place he makes for, or what has held him up.
        if (march.spot.is_some() || march.stuck > HELD) && free(0.).is_none() && run.grabs(foe, [dx, dz], None) {
            return true;
        }
        let round = TURNS.iter().flat_map(|turn| [turn * march.turn, -turn * march.turn]);
        let (to, lift) = round.filter_map(free).next().unwrap_or((at, foe.lift));
        let went = apart(at, to);
        let gained = span - apart(to, toward);
        march.stuck = if gained < min(pace, span) * 0.25 { march.stuck + dt } else { max(0., march.stuck - dt) };
        if went > 0. {
            [foe.x, foe.z] = to;
            foe.lift = lift;
            gun.step += went;
            gun.heading = libm::atan2(to[0] - at[0], at[1] - to[1]);
            gun.facing = gun.heading;
        }
        if foe.status != Status::Walk {
            (foe.status, foe.age) = (Status::Walk, 0.);
        }
        true
    }

    /// A round at whoever of the other army he has in sight.
    fn skirmish(&mut self, run: &mut Run, foe: &mut Enemy, gun: &mut Rifle, march: March) {
        let issue = gun.class.issue();
        let mark = march.mark.and_then(|id| self.soldiers(run, march.side.other()).find(|other| other.id == id));
        let Some(mark) = mark else { return };
        let (id, to) = (mark.id, [mark.x, run.soles(mark) + CHEST, mark.z]);
        gun.facing = libm::atan2(to[0] - foe.x, foe.z - to[2]);
        let Some(land) = run.land.as_deref() else { return };
        let gap = fighting_distance(land, foe, mark);
        if foe.cool > 0. || gun.suppressed > 0. || gap > issue.range {
            return;
        }
        let from = [foe.x, run.soles(foe) + MUZZLE, foe.z];
        // A soldier can step behind a wall or change floors between sight updates.
        if land.field.nearest(from, core::array::from_fn(|i| to[i] - from[i]), 1.).is_some() {
            return;
        }
        let hidden = !land.sees(&run.damage, from, [mark.x, run.soles(mark) + CROUCH, mark.z]);
        let odds = LUCK
            * (1. - 0.6 * gap / issue.range)
            * if mark.status == Status::Walk { RUNNING } else { 1. }
            * if mark.march.is_some_and(|march| march.patient.is_some()) { MEDIC } else { 1. }
            * if hidden { COVERED } else { 1. };
        let (hits, wide) = (self.random.draw() < odds, self.random.draw() - 0.5);
        let aside = if hits { 0. } else { wide * 2.6 + libm::copysign(0.35, wide) };
        let [dx, dz] = [(to[0] - foe.x) / max(0.1, gap), (to[2] - foe.z) / max(0.1, gap)];
        gun.tracer = [to[0] - dz * aside, to[1] + wide * 0.8, to[2] + dx * aside];
        gun.fired = Some(run.t);
        run.sound_at(gun.report(), foe.x, foe.z);
        gun.spend(foe, self.random.draw());
        if hits {
            let damage = round(gun.class) * foe.rank.might();
            let (all, at) = (&mut self.friends, gun.tracer);
            // The rules of a soldier's wounds are written for the enemy's side of the field.
            if march.side == Side::Theirs {
                core::mem::swap(all, &mut run.host);
            }
            run.struck_by_army(id, damage, &["cross", "back", "chest", "gut", "clutch"], at);
            if march.side == Side::Theirs {
                core::mem::swap(all, &mut run.host);
            }
        }
    }
}

impl Conquest {
    /// Somebody of the squad's own army for each of the squad who lies with nobody to see to them.
    pub(super) fn send_medics(&mut self, run: &mut Run) {
        let lying = run.untended();
        for foe in &mut self.friends {
            if let Some(march) = &mut foe.march {
                march.patient = march.patient.filter(|slot| foe.hp > 0. && lying.iter().any(|(id, _)| id == slot));
            }
        }
        for (slot, at) in lying {
            let patient = |foe: &Enemy| foe.march.and_then(|march| march.patient);
            if let Some(index) = self.friends.iter().position(|foe| patient(foe) == Some(slot)) {
                self.hasten(run, index, slot, at);
                continue;
            }
            let walk =
                |foe: &Enemy| run.land.as_deref().map_or(f64::INFINITY, |land| land.walk_to(slot, [foe.x, foe.z]));
            let far = |foe: &Enemy| (walk(foe), apart([foe.x, foe.z], at));
            let free = self.friends.iter_mut().filter(|foe| foe.hp > 0. && foe.t >= 0. && patient(foe).is_none());
            let near = free.min_by(|a, b| far(a).partial_cmp(&far(b)).unwrap_or(core::cmp::Ordering::Equal));
            let Some(foe) = near else { continue };
            let on_foot = Some(walk(foe)).filter(|walk| walk.is_finite()).unwrap_or(0.) / (PACE * HURRIES);
            if let Some(march) = &mut foe.march {
                (march.patient, march.late) = (Some(slot), self.t + LATE + ALLOWS * on_foot);
            }
        }
        self.climb_down(run);
    }

    /// Brings a late medic down beside whoever lies at `at`: where he can walk to them, or else right there.
    fn hasten(&mut self, run: &mut Run, index: usize, slot: u32, at: [f64; 2]) {
        let Some(march) = self.friends[index].march else { return };
        if march.tends || self.t < march.late {
            return;
        }
        let (Some(land), Some(body)) = (run.land.as_deref(), run.body(slot)) else { return };
        // Elevation between two points on rolling terrain is already part of the road.
        // Stay on the stair route while either soldier is above their local terrain.
        let medic = &self.friends[index];
        if land.upstairs([at[0], body.motion.height, at[1]]) || land.upstairs([medic.x, medic.lift, medic.z]) {
            return;
        }
        let [near, far] = DROPS;
        let beside = |random: &mut crate::maths::Random| {
            land.beside(random, at, near, far).filter(|&to| land.straight(to, at, RADIUS))
        };
        let spot = (0..12).find_map(|_| beside(&mut self.random));
        let to = spot.map_or((at, body.motion.height), |to| (to, land.height(to[0], to[1])));
        self.friends[index].drop_at(run, to);
        if let Some(march) = &mut self.friends[index].march {
            march.late = self.t + LATE;
        }
    }

    /// Whoever was brought down shut in, where no way leads on, goes on from the ground beside it.
    fn climb_down(&mut self, run: &mut Run) {
        for foe in &mut self.friends {
            let Some(land) = run.land.as_deref() else { return };
            let done = foe.hp > 0. && foe.march.is_some_and(|march| march.patient.is_none());
            let shut_in = || foe.march.is_some_and(|march| march.stuck > 0.5) && !land.reaches(foe.x, foe.z);
            if done
                && !land.upstairs([foe.x, foe.lift, foe.z])
                && shut_in()
                && let Some([x, z]) = land.beside(&mut self.random, [foe.x, foe.z], 0.5, 14.)
            {
                let lift = land.height(x, z);
                foe.drop_at(run, ([x, z], lift));
            }
        }
    }

    /// Whom of the squad somebody is on their way to.
    pub(super) fn patients(&self) -> impl Iterator<Item = u32> {
        self.friends.iter().filter_map(|foe| foe.march?.patient)
    }
}

impl Enemy {
    /// Takes him from where he is to a place, and so high.
    fn drop_at(&mut self, run: &mut Run, ([x, z], lift): ([f64; 2], f64)) {
        run.burst([self.x, self.lift + 1., self.z], "#9fd8ff", 14, 3.2);
        run.sound_at("arrive", x, z);
        run.burst([x, lift + 1., z], "#9fd8ff", 14, 3.2);
        (self.x, self.z, self.lift, self.appearance) = (x, z, lift, 0.);
    }
}

impl Run {
    /// Where the soldier is whom the army beside the squad has sent to whoever has this pad.
    pub(crate) fn medic(&self, slot: u32) -> Option<[f64; 2]> {
        let Some(Operation::Conquest(conquest)) = self.operation.as_deref() else { return None };
        let sent =
            |foe: &&Enemy| foe.hp > 0. && foe.march.is_some_and(|march| march.patient == Some(slot) && march.tends);
        conquest.friends.iter().find(sent).map(|foe| [foe.x, foe.z])
    }

    /// Where one of the squad is who lies with nobody of it to see to them.
    fn lies(&self, slot: u32) -> Option<[f64; 2]> {
        self.untended().into_iter().find_map(|(id, at)| (id == slot).then_some(at))
    }

    /// A place `far` metres before one of the squad, the way they look.
    fn before(&self, slot: u32, [x, z]: [f64; 2], far: f64) -> Option<[f64; 2]> {
        let yaw = self.body(slot)?.yaw;
        Some([x + far * libm::sin(yaw), z - far * libm::cos(yaw)])
    }

    /// An enemy soldier of a Conquest mission who is not aiming at the squad goes on as his army has him.
    pub(crate) fn march(&mut self, foe: &mut Enemy, gun: &mut Rifle, dt: f64) {
        self.with_operation(|operation, run| {
            if let Operation::Conquest(conquest) = operation {
                conquest.advance(run, foe, gun, dt);
            }
        });
    }
}
