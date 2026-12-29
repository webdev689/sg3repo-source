//! The Lobber: its drum of six, and its grenades, which fly on the frag's own clock, 5 ms at a time, with its weight
//! and its bounce. One goes off on the first thing it meets, or, set to bounce first, when its fuse runs out.

use super::blast::{girth, height, mass};
use super::sight::{Met, along, dot, unit_of};
use crate::casualty::Blast as Source;
use crate::conquest::{Conquest, Side};
use crate::destruction::Pit;
use crate::destruction::collapse::CANNON;
use crate::destruction::field::building::Blow;
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min, unit};
use crate::parts::{Action, HitKind, Stain};
use crate::run::Run;
use crate::sortie::bands::FRAG;
use crate::squad::Cause;
use crate::tables::{FRAG_FUSE, Gun, Kind};
use crate::vehicle::arms::Trigger;
use alloc::vec::Vec;

const SPEED: f64 = 29.;
const FALL: f64 = 9.81;
const STEP: f64 = 0.005;
const RADIUS: f64 = 0.07;
/// Seconds before it can go off on what it meets, about six metres out, and the longest it ever lies about.
const ARM: f64 = 0.2;
const LONG: f64 = 9.;
/// The barrel's line and the look meet this far out.
const MEET: f64 = 26.;
/// What one does by hitting somebody without going off.
const THUMP: f64 = 2.;
/// The muzzle from the eye, metres right, up and ahead.
const HIP: [f64; 3] = [0.108, -0.076, 0.45];
const AIMED: [f64; 3] = [0., -0.174, 0.642];
/// Seconds after a shot that the drum starts to turn.
const TURNS: f64 = 0.1;

/// How a round that bursts on what it meets does its harm. All of it falls within `near`, and none past `reach`.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Shot {
    /// What the page is told went off.
    what: &'static str,
    pub(crate) harm: f64,
    near: f64,
    pub(crate) reach: f64,
    /// The most it takes of a player's hundred, how far off, and of an enemy's hull.
    hurt: f64,
    danger: f64,
    hull: f64,
    /// How near a wall stands to be cracked by it, how wide it scorches, and the hole it digs: how wide, how deep and
    /// how high its lip.
    cracks: f64,
    /// How hard it hits a building.
    fells: Blow,
    scorch: f64,
    hole: [f64; 3],
    /// How hard the view shakes beside it, and how far off that is still felt.
    shake: [f64; 2],
}
/// Three direct hits from the handheld Lobber break a Nest.
const LOB: Shot = Shot {
    what: "lob",
    harm: 8.,
    near: 0.7,
    reach: 4.2,
    hurt: 45.,
    danger: 3.4,
    // One starter load (18 grenades) can just defeat a Meerkat if every grenade lands against its hull.
    hull: 40.,
    cracks: 1.52,
    fells: Blow::of(8, 1.2, 2.5),
    scorch: 1.55,
    hole: [1.12, 0.62, 0.06],
    shake: [0.52, 24.],
};
/// Vehicle launchers share the blast shape and danger to the squad, and sound as a vehicle's gun.
pub(crate) const GRENADE: Shot = Shot { what: "grenade", harm: 7., hull: 28., ..LOB };
/// The Meerkat's cannon.
pub(crate) const SHELL: Shot = Shot {
    what: "tankShell",
    harm: 14.,
    near: 1.2,
    reach: 5.5,
    hurt: 58.,
    danger: 4.6,
    hull: 90.,
    cracks: 2.4,
    fells: CANNON,
    scorch: 2.2,
    hole: [1.9, 0.9, 0.12],
    shake: [0.5, 32.],
};
/// The walker's heavier round hits harder inside the same shell radius.
pub(crate) const SIEGE: Shot = Shot { harm: 17., hull: 120., ..SHELL };

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Drum {
    /// Whether a grenade bounces before it goes off.
    bounce: bool,
    turned: bool,
}

impl Drum {
    /// A full drum is in.
    pub(crate) const fn fill(&mut self) {
        self.turned = true;
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.flag("bounce", self.bounce);
    }
}

/// One grenade on its way.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Lob {
    id: u32,
    /// The seat of the commander who fired it.
    by: usize,
    at: [f64; 3],
    speed: [f64; 3],
    born: f64,
    ticks: u32,
    bounce: bool,
    /// The seconds left of its fuse, once it has struck something and not gone off.
    fuse: Option<f64>,
    turn: f64,
    spin: f64,
    rest: bool,
    hit: Vec<u32>,
}

/// How one ends: what it went off on, and which way that faces.
pub(crate) struct Burst {
    pub at: [f64; 3],
    pub way: [f64; 3],
    pub met: Option<Met>,
    pub line: [f64; 3],
}

/// Where a shot fired now would first touch something.
struct Ahead {
    at: [f64; 3],
    far: f64,
    time: f64,
}

impl Run {
    pub(crate) fn drum_turning(&self) -> bool {
        self.gun == Some(Gun::Lobber) && self.action == Action::Fire
    }

    /// Changes what the grenades do when they strike something.
    pub(crate) fn set_fuse(&mut self) {
        if self.gun != Some(Gun::Lobber) || !self.brings() {
            return;
        }
        let bounce = !self.heavy.drum.bounce;
        self.heavy.drum.bounce = bounce;
        self.sound("lobFuse");
        self.advise(if bounce { "Bounces first, then goes off." } else { "Goes off when it hits." });
    }

    /// One tick of the drum.
    pub(crate) fn work_drum(&mut self, trigger: bool) {
        if self.drum_turning() && !self.heavy.drum.turned && self.act >= TURNS {
            self.heavy.drum.turned = true;
            self.sound("lobTurn");
        }
        if !trigger || !self.heavy_ready() || self.dead {
            return;
        }
        match self.rounds(Gun::Lobber) {
            Some(0) => self.empty_trigger(Gun::Lobber),
            Some(left) if left > 0 => {
                self.load(Gun::Lobber, left - 1);
                self.sprint = false;
                self.pose(Action::Fire);
                self.heavy.drum.turned = false;
                self.sound(Gun::Lobber.arms().fx);
                self.shake = max(self.shake, 0.18);
                let (at, speed) = self.lob_from();
                self.works.serial += 1;
                self.works.lobs.push(Lob {
                    id: self.works.serial,
                    by: self.seat,
                    at,
                    speed,
                    born: self.t,
                    ticks: 0,
                    bounce: self.heavy.drum.bounce,
                    fuse: None,
                    turn: 0.,
                    spin: 21.,
                    rest: false,
                    hit: Vec::new(),
                });
                if left == 1 && self.spent_spares() {
                    let pack = self.pack_left();
                    self.advise(if pack { "Last grenade. Refill from the pack." } else { "Last grenade gone." });
                }
            }
            _ => {}
        }
    }

    /// Where a grenade leaves the muzzle, and how fast.
    fn lob_from(&self) -> ([f64; 3], [f64; 3]) {
        let from = self.muzzle_of(HIP, AIMED);
        let me = &self.player;
        let to = along([me.x, me.y, me.z], self.looking(), MEET);
        let way = unit_of(core::array::from_fn(|i| to[i] - from[i]));
        (from, way.map(|part| part * SPEED))
    }

    /// One tick of every grenade in the air, each in the turn of whoever fired it.
    pub(crate) fn fly_lobs(&mut self) {
        for mut lob in core::mem::take(&mut self.works.lobs) {
            let ticks = libm::floor((self.t - lob.born) * 200. + 1e-8);
            let flies = self.as_commander(lob.by, |run| {
                while f64::from(lob.ticks) < ticks {
                    lob.ticks += 1;
                    if let Some(burst) = run.lob_step(&mut lob) {
                        run.lob_bursts(burst, &LOB);
                        return false;
                    }
                }
                true
            });
            if flies {
                self.works.lobs.push(lob);
            }
        }
    }

    /// 5 ms of flight, and how it ended if it did.
    fn lob_step(&mut self, lob: &mut Lob) -> Option<Burst> {
        let age = f64::from(lob.ticks) * STEP;
        lob.turn += lob.spin * STEP;
        if let Some(fuse) = &mut lob.fuse {
            *fuse -= STEP;
        }
        if lob.fuse.is_some_and(|fuse| fuse <= 0.) || age > LONG {
            return Some(Burst { at: lob.at, way: [0., 1., 0.], met: None, line: [0., -1., 0.] });
        }
        if lob.rest {
            let [x, y, z] = lob.at;
            lob.rest = self.floor_under(x, z, y - self.soil(x, z) + 0.1) >= y - RADIUS - 0.05;
            return None;
        }
        lob.speed[1] -= FALL * STEP;
        let (hard, way) = (hypot(&lob.speed), unit_of(lob.speed));
        let far = hard * STEP;
        if far < 1e-6 {
            return None;
        }
        let met = self.met(lob.at, way, far + RADIUS);
        let live = !lob.bounce && lob.fuse.is_none() && age >= ARM;
        if self.hull_on(lob.at, way, met.map_or(far, |met| met.far) + RADIUS).is_some() {
            if live {
                return Some(Burst { at: lob.at, way: way.map(|part| -part), met: None, line: way });
            }
            lob.speed = lob.speed.map(|part| part * -0.3);
            lob.fuse.get_or_insert(FRAG_FUSE);
            return None;
        }
        let next = along(lob.at, way, met.map_or(far, |met| max(0., met.far - RADIUS)));
        if let Some(index) = self.lob_meets(next).filter(|&index| !lob.hit.contains(&self.host[index].id)) {
            if live {
                return Some(Burst { at: next, way: way.map(|part| -part), met: None, line: way });
            }
            // Too near to have armed, or set to bounce: it thumps into them and drops.
            let foe = &self.host[index];
            let out = unit_of([next[0] - foe.x, 0., next[2] - foe.z]);
            lob.hit.push(foe.id);
            if hard > 5. {
                self.round_in(index, THUMP, way, Source::Strike);
                self.happened("lobThump", next, out, "flesh", hard);
            }
            let into = dot(lob.speed, out);
            if into < 0. {
                lob.speed = along(lob.speed, out, -1.3 * into);
            }
            lob.speed = lob.speed.map(|part| part * 0.3);
            lob.at = next;
            lob.fuse.get_or_insert(FRAG_FUSE);
            return None;
        }
        let Some(met) = met else {
            lob.at = next;
            return None;
        };
        let face = self.facing_of(&met);
        if live {
            return Some(Burst { at: next, way: face, met: Some(met), line: way });
        }
        self.lob_bounces(lob, next, face, &met);
        None
    }

    /// The frag's bounce: a wall gives back about half, the ground a third, and a hard knock scrubs its speed.
    fn lob_bounces(&mut self, lob: &mut Lob, next: [f64; 3], face: [f64; 3], met: &Met) {
        lob.at = along(next, face, 0.004);
        let (flat, into) = (face[1] > 0.55, -dot(lob.speed, face));
        if into > 0. {
            lob.speed = along(lob.speed, face, (1. + if flat { 0.37 } else { 0.52 }) * into);
        }
        let drag = if into <= 0.6 {
            0.951
        } else if flat {
            0.62
        } else {
            0.8
        };
        let [x, y, z] = lob.speed;
        lob.speed = [x * drag, if flat { y } else { y * drag }, z * drag];
        lob.spin = clamp(lob.spin * -0.6, -26., 26.);
        if into > 0.6 {
            self.happened("lobBounce", met.at, face, self.stuff_of(met), into);
        }
        lob.fuse.get_or_insert(FRAG_FUSE);
        if flat && into < 0.35 && hypot(&lob.speed) < 0.4 {
            lob.rest = true;
            lob.speed = [0.; 3];
        }
    }

    /// How far a point is from a creature's body.
    fn lob_gap(&self, index: usize, [x, y, z]: [f64; 3]) -> f64 {
        let foe = &self.host[index];
        let foot = self.footing_of(index) + foe.ordeal.up();
        let high = if foe.hp > 0. { height(foe.kind) } else { 0.3 };
        max(0., hypot(&[foe.x - x, y - clamp(y, foot + 0.1, foot + high), foe.z - z]) - girth(foe.kind))
    }

    fn lob_meets(&self, at: [f64; 3]) -> Option<usize> {
        (0..self.host.len()).find(|&index| {
            let foe = &self.host[index];
            foe.hp > 0.
                && foe.t >= 0.
                && !foe.phased()
                && foe.ordeal.gone.is_none()
                && self.lob_gap(index, at) < RADIUS + 0.04
        })
    }

    /// Everything near it at once, unless something solid stands between.
    pub(crate) fn lob_bursts(&mut self, burst: Burst, shot: &Shot) {
        self.burst_lands(burst, shot, Trigger::Pilot(self.seat), None);
    }

    /// A relief crew has the same shell and cover tests. Its fire cannot clear the squad's objective
    /// or wound the squad. The ground bears the same damage and nearby patrols hear it.
    pub(crate) fn relief_burst(&mut self, burst: Burst) {
        self.burst_lands(burst, &SHELL, Trigger::Relief, None);
    }

    /// Use the shooter recorded at launch. A commander taking the seat while a grenade is airborne
    /// inherits its empty chamber, never its kills. Conquest has already presented the opposing soldiers.
    pub(crate) fn burst_lands(&mut self, burst: Burst, shot: &Shot, by: Trigger, field: Option<&mut Conquest>) {
        let at = along(burst.at, burst.way, 0.12);
        let [x, y, z] = at;
        let from = [x, y + 0.12, z];
        let stuff = burst.met.as_ref().map_or("soil", |met| self.stuff_of(met));
        self.happened(shot.what, at, burst.way, stuff, 1.);
        self.works.noises.push((at, FRAG));
        let before = self.kills;
        let sees = |run: &Self, end: [f64; 3]| {
            let ray = core::array::from_fn(|i| end[i] - from[i]);
            run.lob_reaches(from, end) && field.as_ref().is_none_or(|fight| fight.barrier_hit(from, ray, 1.).is_none())
        };
        if matches!(by, Trigger::Pilot(_)) {
            self.commit_caught(at, shot.reach);
        }
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.phased() || foe.t < 0. || foe.kind == Kind::Bulwark || foe.ordeal.gone.is_some() {
                continue;
            }
            let far = self.lob_gap(index, at);
            let harm = libm::ceil(shot.harm * unit((shot.reach - far) / (shot.reach - shot.near)));
            let foot = self.footing_of(index) + foe.ordeal.up();
            let seen = |part: f64| sees(self, [foe.x, foot + height(foe.kind) * part, foe.z]);
            if harm == 0. || !seen(0.75) && !seen(0.3) {
                continue;
            }
            if !matches!(by, Trigger::Pilot(_)) {
                if foe.kind == Kind::Soldier && matches!(by, Trigger::Crew(_)) {
                    self.struck_by_army(foe.id, harm, &["blast", "cross", "back"], at);
                } else {
                    self.faction_hit(index, harm);
                }
                continue;
            }
            if foe.kind == Kind::Nest {
                self.pound(index, harm);
                continue;
            }
            self.lob_throws(index, harm, at, [far, shot.reach]);
        }
        if matches!(by, Trigger::Pilot(_)) {
            self.blast_hulls(at, shot.reach, shot.hull);
            if self.kills > before {
                self.hit_kind = HitKind::Kill;
            }
            self.lob_hurts(from, at, shot);
            self.others_too(|run| run.lob_hurts(from, at, shot));
        } else if let Trigger::Crew(side) = by {
            for index in 0..self.vehicles.len() {
                let car = &self.vehicles[index];
                if !car.intact() || car.hostile != (side == Side::Ours) {
                    continue;
                }
                let gap = car.blast_gap(at);
                if gap < shot.reach && sees(self, [car.x, car.y + 1.3, car.z]) {
                    self.batter_hull(car.id, shot.hull * (1. - 0.7 * gap / shot.reach), [x, z], false);
                }
            }
            if side == Side::Theirs && !self.stage.spares_player {
                // Riders have already paid through their hull. Include recruits on foot as well as commanders.
                for (slot, [sx, eye, sz]) in self.afoot() {
                    let dy = y - clamp(y, eye - 1.5, eye + 0.1);
                    let far = max(0., hypot(&[sx - x, dy, sz - z]) - 0.3);
                    let hurt = libm::ceil(shot.hurt * unit(1. - far / shot.danger));
                    if hurt > 0. && (sees(self, [sx, eye - 0.2, sz]) || sees(self, [sx, eye - 1.1, sz])) {
                        self.stand_in(slot);
                        self.harm(Cause::Blast, x, z, hurt);
                        self.stand_back();
                    }
                }
            }
            if let Some(fight) = field {
                fight.shell_sections(self, side, at, shot.reach, &|end| {
                    let gap = max(0., hypot(&[x - end[0], y - end[1], z - end[2]]) - 0.4);
                    if self.lob_reaches(from, end) {
                        libm::ceil(shot.harm * unit((shot.reach - gap) / (shot.reach - shot.near)))
                    } else {
                        0.
                    }
                });
            }
        }
        // The world is cut last, so that what it breaks has sheltered what stood behind it.
        if burst.met.is_some_and(|met| met.solid.is_some()) {
            self.shoot_land(along(burst.at, burst.line, -0.1), burst.line, 0.6, 4);
        }
        if let Some(land) = &mut self.land {
            for (at, broke) in land.field.melt(burst.at, shot.cracks, self.t) {
                self.splinter(at, broke);
            }
        }
        self.pummel(burst.at, shot.fells);
        let over = burst.at[1] - self.soil(x, z);
        if over < 1.4 {
            self.stain(x, z, Stain::Scorch, shot.scorch);
        }
        if over < 0.38 && self.land.as_ref().is_some_and(|land| land.digs(x, z)) {
            let [radius, depth, lip] = shot.hole;
            self.damage.dig_pit(Pit { x, z, radius, depth, lip, to: None });
        }
    }

    fn lob_reaches(&self, from: [f64; 3], to: [f64; 3]) -> bool {
        let line: [f64; 3] = core::array::from_fn(|i| to[i] - from[i]);
        let far = hypot(&line);
        far < 0.3 || self.met(from, unit_of(line), far - 0.12).is_none()
    }

    /// Its harm to one creature so `far` from its middle, of its whole `reach`, and how it throws them.
    fn lob_throws(&mut self, index: usize, harm: f64, [x, _, z]: [f64; 3], [far, reach]: [f64; 2]) {
        let near = 1. - unit(far / reach);
        let foe = &self.host[index];
        if foe.kind == Kind::Soldier {
            self.splash_soldier(index, far, harm, Source::Local);
            return;
        }
        let (dx, dz, stood) = (foe.x - x, foe.z - z, foe.hp > 0.);
        let (flat, lives) = (max(0.35, hypot(&[dx, dz])), foe.hp > harm);
        let light = 1. / mass(foe.kind);
        let [a, b, turn] = [self.random.draw(), self.random.draw(), self.random.draw()];
        let speed = (2.6 + 7.2 * near) * light * (0.8 + 0.4 * a);
        let push = [dx / flat * speed, (1.8 + 5. * near) * (0.8 + 0.4 * b), dz / flat * speed];
        let ordeal = &mut self.host[index].ordeal;
        ordeal.char = max(ordeal.char, near * 0.85);
        if !stood {
            ordeal.throw(push.map(|part| part * 0.8), turn * 8. - 4.);
            return;
        }
        // One that lives is knocked back off its feet, not flung.
        let share = if lives { 0.55 } else { 1. };
        let spin = (if turn < 0.5 { -1. } else { 1. }) * (1.4 + 6. * (turn % 0.5)) * min(1., harm / 6.);
        ordeal.throw(push.map(|part| part * share), if lives { 0. } else { spin });
        self.pound(index, harm);
    }

    /// What one does to a player near it, whoever fired it.
    fn lob_hurts(&mut self, from: [f64; 3], [x, y, z]: [f64; 3], shot: &Shot) {
        let me = self.player;
        self.shake = max(self.shake, shot.shake[0] * (1. - unit(self.near(x, z) / shot.shake[1])));
        let foot = self.feet();
        let far = max(0., hypot(&[me.x - x, y - clamp(y, foot + 0.1, foot + 1.7), me.z - z]) - 0.3);
        let hurt = libm::ceil(shot.hurt * unit(1. - far / shot.danger));
        let seen = |up: f64| self.lob_reaches(from, [me.x, foot + up, me.z]);
        if hurt == 0. || self.stage.spares_player || !seen(1.4) && !seen(0.5) {
            return;
        }
        if self.gunner.is_some() {
            return self.harm(Cause::Blast, x, z, hurt);
        }
        let near = unit(1. - far / shot.danger);
        let flat = max(0.5, hypot(&[me.x - x, me.z - z]));
        let speed = (1.5 + 4.5 * near) / flat;
        self.brunt.push((me.x - x) * speed, (me.z - z) * speed);
        self.player.motion.thrown(1. + 2.4 * near);
        self.harm(Cause::Blast, x, z, hurt);
    }

    /// Flies a shot ahead of time, for the glass on the gun and the bead on its ladder.
    fn foresee(&self) -> Option<Ahead> {
        let (mut at, mut speed) = self.lob_from();
        let (step, mut flown) = (0.04, 0.);
        for beat in 0..150 {
            let next =
                [at[0] + speed[0] * step, at[1] + speed[1] * step - FALL * step * step * 0.5, at[2] + speed[2] * step];
            let line = core::array::from_fn(|i| next[i] - at[i]);
            let far = hypot(&line);
            if let Some(met) = self.met(at, unit_of(line), far) {
                let time = (f64::from(beat) + met.far / far) * step;
                return Some(Ahead { at: met.at, far: flown + met.far, time });
            }
            flown += far;
            at = next;
            speed[1] -= FALL * step;
        }
        None
    }

    pub(crate) fn write_lobs(&self, out: &mut Writer<'_>) {
        if !self.works.lobs.is_empty() {
            out.open("lobs", "[");
            for lob in &self.works.lobs {
                out.open("", "[");
                let fuse = lob.fuse.unwrap_or(-1.);
                for value in
                    [f64::from(lob.id)].into_iter().chain(lob.at).chain(lob.speed).chain([lob.born, lob.turn, fuse])
                {
                    out.number("", value);
                }
                out.close("]");
            }
            out.close("]");
        }
    }

    /// Where a shot fired now would strike, for the sight of the Lobber in the hand.
    pub(super) fn write_ahead(&self, out: &mut Writer<'_>) {
        if self.gun != Some(Gun::Lobber) {
            return;
        }
        if let Some(Ahead { at: [x, y, z], far, time }) = self.foresee() {
            out.open("ahead", "{");
            for (key, value) in [("x", x), ("y", y), ("z", z), ("far", far)] {
                out.number(key, value);
            }
            out.flag("armed", time >= ARM);
            out.close("}");
        }
    }
}
