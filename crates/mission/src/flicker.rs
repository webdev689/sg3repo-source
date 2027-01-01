//! The gallery Flicker operates on mission ticks. Tracking, the locked telegraph and
//! damage all use one world ray, clipped against the current wreck on every tick.
use crate::Run;
use crate::json::Writer;
use crate::maths::{hypot, max, min};
use crate::parts::{Enemy, Player, Spot, Status};
use crate::rank::Rank;
use crate::squad::Cause;

mod shift;
#[cfg(test)]
mod tests;

const LOCK: u32 = 52;
const CHARGE: u32 = 69;
const FIRE: u32 = 41;
const RECOVER: u32 = 48;
const STUN: u32 = 65;
const WAIT: u32 = 23;
const RANGE: f64 = 17.;
const BEAM: f64 = 0.14;
const PILOT: f64 = 0.28;
const MUZZLE: f64 = 0.93;
type Point = [f64; 3];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Phase {
    Listen,
    Idle,
    Walk,
    Charge,
    Fire,
    Shift,
    Recover,
    Stun,
    Death,
}

impl Phase {
    fn name(self) -> &'static str {
        match self {
            Self::Listen => "listen",
            Self::Idle => "idle",
            Self::Walk => "walk",
            Self::Charge => "charge",
            Self::Fire => "fire",
            Self::Shift => "shift",
            Self::Recover => "recover",
            Self::Stun => "stun",
            Self::Death => "death",
        }
    }
}

/// The shot and shift are commitments. Their original direction and endpoints must
/// survive both a new player position and a change in cover.
#[derive(Clone, Debug, PartialEq)]
pub struct Flicker {
    phase: Phase,
    tick: u32,
    yaw: f64,
    gallery: bool,
    demo: bool,
    stress: u32,
    spent: bool,
    burst: bool,
    backing: bool,
    ready: u32,
    cooldown: u32,
    direction: Point,
    ray: Point,
    from: Point,
    to: Point,
    seed: u32,
    shifts: u32,
    departures: [Spot; 3],
}

impl Flicker {
    #[must_use]
    pub fn new(seed: u32, intro: bool) -> Self {
        Self {
            phase: if intro { Phase::Listen } else { Phase::Idle },
            tick: 0,
            yaw: if intro { -core::f64::consts::FRAC_PI_2 } else { 0. },
            gallery: intro,
            demo: intro,
            stress: 0,
            spent: false,
            burst: false,
            backing: false,
            ready: 39,
            cooldown: 0,
            direction: [0.; 3],
            ray: [0.; 3],
            from: [0.; 3],
            to: [0.; 3],
            seed,
            shifts: 0,
            departures: [Spot { x: 0., z: 0. }; 3],
        }
    }

    fn enter(&mut self, phase: Phase) {
        self.phase = phase;
        self.tick = 0;
        self.stress = 0;
        self.spent = false;
        self.backing = false;
    }

    #[must_use]
    pub fn invulnerable(&self) -> bool {
        self.phase == Phase::Shift && (4..24).contains(&self.tick)
    }

    #[must_use]
    pub fn multiplier(&self) -> f64 {
        if matches!(self.phase, Phase::Stun | Phase::Recover) { 1.5 } else { 1. }
    }

    /// Query before damage so a lethal last impact still gets the rupture bonus.
    #[must_use]
    pub fn rupture(&self, rank: Rank) -> bool {
        let hits = match rank {
            Rank::Lesser | Rank::Minor => 3,
            Rank::Major => 5,
            Rank::Elite | Rank::Miniboss | Rank::Boss => 12,
        };
        self.phase == Phase::Charge && self.stress + 1 >= hits
    }

    /// Register one surviving impact. Enough to stagger its rank must land in the same windup.
    pub fn hit(&mut self, rank: Rank) -> bool {
        if self.rupture(rank) {
            self.enter(Phase::Stun);
            self.demo = false;
            return true;
        }
        if self.phase == Phase::Charge {
            self.stress += 1;
        }
        false
    }

    /// Walking somewhere, the way it faces, or standing, while it has no one to aim at.
    pub(crate) fn stroll(&mut self, toward: Option<[f64; 2]>) {
        let phase = if toward.is_some() { Phase::Walk } else { Phase::Idle };
        if self.phase != phase {
            self.enter(phase);
        }
        self.tick = self.tick.saturating_add(1);
        if let Some([x, z]) = toward {
            self.yaw = libm::atan2(x, z);
        }
    }

    /// Whether it is in the middle of something that plays out whatever else there is to do.
    pub(crate) fn busy(&self) -> bool {
        !matches!(self.phase, Phase::Idle | Phase::Walk)
    }

    pub fn die(&mut self) {
        self.burst = self.phase == Phase::Charge;
        self.demo = false;
        self.enter(Phase::Death);
    }

    /// The line has stopped following the player, or the shot is already on its way down it.
    pub(crate) fn locked(&self) -> bool {
        self.phase == Phase::Fire || self.phase == Phase::Charge && self.tick >= LOCK
    }

    #[must_use]
    pub fn burst(&self) -> bool {
        self.burst
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        fn point(out: &mut Writer<'_>, key: &str, values: &[f64]) {
            out.open(key, "[");
            for &value in values {
                out.number("", value);
            }
            out.close("]");
        }
        out.open("flicker", "{");
        out.text("state", self.phase.name());
        out.whole("tick", self.tick);
        out.number("yaw", self.yaw);
        out.unseen(|out| out.flag("gallery", self.gallery));
        out.flag("demo", self.demo);
        out.flag("locked", self.locked());
        out.flag("invulnerable", self.invulnerable());
        out.flag("burst", self.burst);
        out.flag("backing", self.backing);
        out.whole("ready", self.ready);
        out.unseen(|out| {
            out.whole("cooldown", self.cooldown);
            out.whole("seed", self.seed);
            out.whole("shifts", self.shifts);
        });
        if matches!(self.phase, Phase::Charge | Phase::Fire) {
            out.unseen(|out| {
                out.whole("stress", self.stress);
                out.flag("spent", self.spent);
                point(out, "direction", &self.direction);
            });
            point(out, "ray", &self.ray);
        }
        if self.phase == Phase::Shift {
            out.open("shift", "{");
            point(out, "from", &self.from);
            point(out, "to", &self.to);
            out.close("}");
        }
        out.unseen(|out| {
            out.open("departures", "[");
            for spot in self.departures.iter().take(self.shifts as usize) {
                point(out, "", &[spot.x, spot.z]);
            }
            out.close("]");
        });
        out.close("}");
    }
}

pub(crate) fn target(me: Player) -> Point {
    [me.x, me.motion.height + if me.motion.low { 0.68 } else { 1.12 }, me.z]
}

fn difference(from: Point, to: Point) -> Point {
    [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
}

pub(crate) fn clip(run: &Run, from: Point, direction: Point, limit: f64) -> f64 {
    // The opening's deck. A mission's own ground stops it like any wall.
    let level = run.land.is_none() && direction[1] < 0.;
    let cap = if level { min(limit, -from[1] / direction[1]) } else { limit };
    let mut wall = run.wall_hit(from, direction, cap).unwrap_or(cap);
    if let Some(land) = &run.land {
        if let Some((_, distance)) = run.barrier_hit(from, direction, wall) {
            wall = distance;
        }
        // A sight test passes a segment. A live beam passes a unit direction.
        wall = min(wall, run.land_reach(land, from, direction, wall * hypot(&direction)));
    }
    run.damage.nearest(from, direction, wall).map_or(wall, |(_, distance)| distance)
}

pub(crate) fn sees(run: &Run, from: Point, to: Point) -> bool {
    clip(run, from, difference(from, to), 1.) >= 1.
}

/// Intersect the finite ray with the height interval of an upright pilot, then
/// find the closest horizontal approach within that interval. The centre check
/// prevents the beam radius from grazing someone through the far side of cover.
pub(crate) fn touches(run: &Run, from: Point, end: Point) -> bool {
    let me = run.player;
    let feet = me.motion.height;
    let top = feet + if me.motion.low { 1.32 } else { 1.78 };
    let (mut start, mut finish) = (0., 1.);
    let [dx, dy, dz] = difference(from, end);
    if dy.abs() < 1e-9 {
        if !(feet - BEAM..=top + BEAM).contains(&from[1]) {
            return false;
        }
    } else {
        let a = (feet - BEAM - from[1]) / dy;
        let b = (top + BEAM - from[1]) / dy;
        start = max(start, min(a, b));
        finish = min(finish, max(a, b));
        if start > finish {
            return false;
        }
    }
    let (x, z) = (me.x - from[0], me.z - from[2]);
    let along = (x * dx + z * dz) / max(1e-12, dx * dx + dz * dz);
    let t = crate::maths::clamp(along, start, finish);
    hypot(&[x - t * dx, z - t * dz]) < PILOT + BEAM
        && sees(run, from, [me.x, crate::maths::clamp(from[1] + dy * t, feet, top), me.z])
}

impl Flicker {
    fn track(&mut self, from: Point, to: Point) {
        let delta = difference(from, to);
        let span = hypot(&delta);
        if span > 1e-9 {
            self.yaw = libm::atan2(delta[0], delta[2]);
            self.direction = delta.map(|value| value / span);
        } else {
            // A pilot at the exact muzzle must not resurrect an earlier shot direction.
            self.direction = [libm::sin(self.yaw), 0., libm::cos(self.yaw)];
        }
    }

    fn charge(&mut self, run: &mut Run, from: Point, to: Point) {
        self.enter(Phase::Charge);
        self.track(from, to);
        run.enemy_sound("flickerCharge", from[0], from[2]);
    }

    /// A battlefield beam uses the same muzzle, tracking window, fixed ray and recovery as a
    /// shot at the player. Crossing behind cover during the lock can still save the soldier.
    pub(crate) fn support_shot(&mut self, run: &mut Run, foe: &Enemy, to: Point) -> bool {
        let from = [foe.x, foe.lift + MUZZLE * foe.scale(), foe.z];
        self.tick = self.tick.saturating_add(1);
        match self.phase {
            Phase::Idle | Phase::Walk => self.charge(run, from, to),
            Phase::Charge => {
                if self.tick <= LOCK && sees(run, from, to) {
                    self.track(from, to);
                }
                if self.tick >= CHARGE {
                    self.enter(Phase::Fire);
                    run.enemy_sound("flickerFire", foe.x, foe.z);
                }
            }
            Phase::Fire if self.tick >= FIRE => self.enter(Phase::Recover),
            Phase::Fire => {}
            Phase::Stun if self.tick >= STUN => self.enter(Phase::Idle),
            Phase::Recover if self.tick >= RECOVER => self.enter(Phase::Idle),
            _ => return false,
        }
        if !matches!(self.phase, Phase::Charge | Phase::Fire) {
            return false;
        }
        let length = clip(run, from, self.direction, RANGE);
        self.ray = core::array::from_fn(|i| from[i] + length * self.direction[i]);
        let delta = difference(from, to);
        let along = delta.iter().zip(self.direction).map(|(a, b)| a * b).sum::<f64>().clamp(0., length);
        let closest = core::array::from_fn(|i| from[i] + along * self.direction[i]);
        if self.phase == Phase::Fire
            && !self.spent
            && hypot(&difference(closest, to)) < PILOT + BEAM
            && sees(run, from, to)
        {
            self.spent = true;
            return true;
        }
        self.hit_cover(run, from, length);
        false
    }

    /// A pulse scorches cover once on ignition. The live beam can still catch a body
    /// entering its path later. Warning rays and the specimen demonstration leave cover intact.
    fn hit_cover(&self, run: &mut Run, from: Point, length: f64) {
        if self.phase == Phase::Fire && self.tick == 0 && !self.demo && !self.spent && length < RANGE {
            run.shoot_cover(from, self.direction, length, 1);
        }
    }

    fn advance(&mut self, run: &mut Run, foe: &mut Enemy, dt: f64) {
        let from = [foe.x, foe.lift + MUZZLE * foe.scale(), foe.z];
        let to = target(run.player);
        self.tick = self.tick.saturating_add(1);
        // A Miniboss under 35% of its health takes aim in three quarters of the time and shifts more often. The line
        // still holds as long as ever before the shot.
        let hurry = foe.rank == Rank::Miniboss && foe.hp < 0.35 * foe.full;
        if hurry && self.phase == Phase::Charge && self.tick < LOCK && self.tick % 4 == 3 {
            self.tick += 1;
        }
        // The silhouette is present before the bend opens. An early hit can
        // wake it, but waiting uphill does not spend the warning shot.
        if self.phase == Phase::Listen && run.furthest_z > 155. && foe.hp >= foe.full {
            return;
        }
        let rest = if hurry { 2 } else { 1 };
        self.ready = self.ready.saturating_sub(rest);
        self.cooldown = self.cooldown.saturating_sub(rest);
        if run.player.hp <= 0. && self.phase != Phase::Fire {
            self.demo = false;
            self.enter(Phase::Idle);
            return;
        }
        match self.phase {
            Phase::Listen if self.ready > 0 => return,
            // The training shot targets the specimen, even if the pilot runs into the beam.
            Phase::Listen => self.charge(run, from, [6., foe.lift + 1.35, 143.]),
            Phase::Charge => {
                if !self.demo && self.tick <= LOCK && sees(run, from, to) {
                    self.track(from, to);
                }
                if self.tick == CHARGE {
                    self.enter(Phase::Fire);
                    run.enemy_sound("flickerFire", foe.x, foe.z);
                }
            }
            Phase::Fire if self.tick == FIRE => {
                if !self.demo {
                    foe.round = 1;
                    self.enter(Phase::Recover);
                    return;
                }
                self.ready = WAIT;
                self.stalk(run, foe, dt, true);
                self.demo = false;
            }
            Phase::Fire => {}
            Phase::Shift => return self.travel(run, foe),
            Phase::Recover if self.tick < RECOVER => return,
            Phase::Stun if self.tick < STUN => return,
            Phase::Stun | Phase::Recover => {
                self.ready = WAIT;
                self.stalk(run, foe, dt, true);
            }
            Phase::Death => return,
            Phase::Idle | Phase::Walk => self.stalk(run, foe, dt, false),
        }
        if matches!(self.phase, Phase::Charge | Phase::Fire) {
            let clear = clip(run, from, self.direction, RANGE);
            // wall_hit excludes the ridden vehicle. Resolve that one explicitly
            // against its actual hull after lock, never against a pilot-sized proxy.
            let mounted = run.occupied_hull();
            let hull = mounted.and_then(|car| car.intercept(from, self.direction, clear));
            let length = hull.map_or(clear, |contact| contact.at);
            self.ray = core::array::from_fn(|i| from[i] + length * self.direction[i]);
            if self.phase == Phase::Fire
                && !self.demo
                && !self.spent
                && if mounted.is_some() { hull.is_some() } else { touches(run, from, self.ray) }
            {
                self.spent = true;
                run.harm(Cause::Beam, foe.x, foe.z, 25. * foe.rank.might());
            } else {
                self.hit_cover(run, from, length);
            }
        }
    }
}

impl Run {
    pub(crate) fn advance_flicker(&mut self, foe: &mut Enemy, dt: f64) {
        if let Some(mut hunt) = foe.flicker.take() {
            hunt.advance(self, foe, dt);
            foe.status = match hunt.phase {
                Phase::Walk => Status::Walk,
                Phase::Death => Status::Death,
                _ => Status::Idle,
            };
            foe.flicker = Some(hunt);
        }
    }
}
