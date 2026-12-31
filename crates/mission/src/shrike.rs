//! Shrikes fill an existing outdoor brood slot. Their flight, fire and fall run on
//! the same tick and victim selection as the rest of the squad's attackers.
use crate::Run;
use crate::flicker::{clip, sees, target, touches};
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min, unit};
use crate::parts::{Enemy, Stain, Status};
use crate::squad::Cause;

type Point = [f64; 3];
const LOCK: f64 = 0.68;
const CORE: f64 = 0.43;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Phase {
    Cruise,
    Charge,
    Fire,
    Recover,
    Stun,
    Death,
}
impl Phase {
    const fn name(self) -> &'static str {
        match self {
            Self::Cruise => "cruise",
            Self::Charge => "charge",
            Self::Fire => "fire",
            Self::Recover => "recover",
            Self::Stun => "stun",
            Self::Death => "death",
        }
    }
}

/// Narrow forward spines, a broad membrane fan, or a thorn-covered shell.
/// The painted silhouette predicts the firing rhythm even in a mixed band.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Strain {
    health: f64,
    height: f64,
    pace: f64,
    reach: f64,
    windup: f64,
    speed: f64,
    harm: f64,
    rest: f64,
}
const STRAINS: [Strain; 3] = [
    Strain { health: 2.8, height: 3.1, pace: 6.2, reach: 13., windup: 0.82, speed: 22., harm: 10., rest: 2.55 },
    Strain { health: 3.4, height: 4.5, pace: 7.8, reach: 10., windup: 0.94, speed: 18., harm: 8., rest: 2.05 },
    Strain { health: 4.4, height: 3.7, pace: 4.5, reach: 16., windup: 1.12, speed: 16., harm: 16., rest: 3.2 },
];

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Shrike {
    morph: u8,
    phase: Phase,
    progress: f64,
    yaw: f64,
    aim: Point,
}

impl Shrike {
    pub(crate) const fn new(morph: u8) -> Self {
        Self { morph, phase: Phase::Cruise, progress: 0., yaw: 0., aim: [0.; 3] }
    }
    const fn strain(self) -> Strain {
        STRAINS[self.morph as usize]
    }
    pub(crate) const fn health(self) -> f64 {
        self.strain().health
    }
    pub(crate) fn locked(self) -> bool {
        self.phase == Phase::Charge && self.progress >= LOCK
    }
    pub(crate) const fn released(self) -> bool {
        matches!(self.phase, Phase::Fire)
    }
    fn enter(&mut self, phase: Phase) {
        self.progress = 0.;
        self.phase = phase;
        if !matches!(phase, Phase::Charge | Phase::Fire) {
            self.aim = [0.; 3];
        }
    }
    pub(crate) fn die(&mut self) {
        self.enter(Phase::Death);
    }
    pub(crate) fn hit(&mut self) -> bool {
        if self.phase != Phase::Charge {
            return false;
        }
        self.enter(Phase::Stun);
        true
    }
    pub(crate) fn write(self, out: &mut Writer<'_>) {
        out.open("shrike", "{");
        out.whole("morph", u32::from(self.morph));
        out.text("phase", self.phase.name());
        out.number("yaw", self.yaw);
        out.number("progress", self.progress);
        out.open("aim", "[");
        for coordinate in self.aim {
            out.number("", coordinate);
        }
        out.close("]");
        out.close("}");
    }

    fn track(&mut self, from: Point, to: Point) {
        self.aim = to;
        self.yaw = libm::atan2(to[0] - from[0], to[2] - from[2]);
    }

    // One visible bolt and one finite, swept segment per tick. Recheck the
    // segment against cover and the actual ridden hull even after firing.
    fn bolt(&mut self, run: &mut Run, foe: &Enemy, from: Point, dt: f64) -> bool {
        let span: Point = core::array::from_fn(|i| self.aim[i] - from[i]);
        let distance = max(0.01, hypot(&span));
        let old = self.progress;
        self.progress = unit(old + dt / max(0.12, distance / self.strain().speed));
        let start: Point = core::array::from_fn(|i| from[i] + span[i] * old);
        let step: Point = span.map(|component| component * (self.progress - old));
        let clear = clip(run, start, step, 1.);
        let hull = run.occupied_hull();
        let hit = hull.and_then(|car| car.intercept(start, step, clear));
        let length = hit.map_or(clear, |impact| impact.at);
        let end: Point = core::array::from_fn(|i| start[i] + step[i] * length);
        let contact = hit.is_some() || (hull.is_none() && touches(run, start, end));
        if contact {
            run.harm(Cause::Beam, foe.x, foe.z, self.strain().harm * foe.rank.might());
        }
        if clear < 1. || contact || self.progress >= 1. {
            run.burst(end, "#ff8358", 5, 1.7);
            return true;
        }
        false
    }
}

// Move the body, not the wingtips. Bound each step and probe the next
// volume before accepting it. Doors, terrain and low ceilings block pursuit.
fn open(run: &Run, [x, y, z]: Point) -> bool {
    if run.land.is_none() {
        return run.passage_airspace(x, y, z);
    }
    run.land.as_ref().is_some_and(|land| {
        land.opens(x, z, y)
            && y >= land.bed(x, z) - 0.01
            && !land.field.blocked([x, y, z], 0.47, 0.88)
            && run.damage.nearest([x, y, z], [0., 1., 0.], 0.88).is_none()
            && run.first_hull(None, [x, y, z], [0., 1., 0.], 0.88).is_none()
    })
}

// A Shrike may enter the space beneath a bridge, unlike a walking brood.
fn flight_floor(run: &Run, foe: &Enemy) -> f64 {
    match &run.land {
        Some(land) => land.floor_by(foe.x, foe.z, foe.lift),
        None => run.footing(foe.x, foe.z),
    }
}

fn fly(run: &Run, foe: &mut Enemy, wing: Shrike, goal: [f64; 2], pace: f64, dt: f64) -> bool {
    let tune = wing.strain();
    let goal = if run.land.is_none() { crate::passages::flight_path(foe.t) } else { goal };
    let [dx, dz] = [goal[0] - foe.x, goal[1] - foe.z];
    let distance = hypot(&[dx, dz]);
    let step = min(pace * dt, 0.22) / max(0.001, max(distance, pace * dt));
    let (vx, vz) = (dx * step, dz * step);
    let high = flight_floor(run, foe) + tune.height + 0.56 * libm::sin(1.7 * foe.t + f64::from(foe.id));
    let y = foe.lift + clamp(high - foe.lift, -3.4 * dt, 4.7 * dt);
    let side = if foe.id.is_multiple_of(2) { 1. } else { -1. };
    for (sx, sz, up) in
        [(vx, vz, y), (vx, vz, foe.lift), (vz * side, -vx * side, y), (-vz * side, vx * side, y), (0., 0., y)]
    {
        let point = [foe.x + sx, up, foe.z + sz];
        if open(run, point) {
            [foe.x, foe.lift, foe.z] = point;
            return sx.abs() + sz.abs() > 1e-6;
        }
    }
    false
}

impl Run {
    pub(crate) fn shrike_patrol(&self, foe: &mut Enemy, goal: Option<([f64; 2], f64)>, dt: f64) -> bool {
        let Some(mut wing) = foe.shrike else { return false };
        if wing.phase != Phase::Cruise {
            wing.enter(Phase::Cruise);
        }
        let (at, haste) = goal.unwrap_or(([foe.x, foe.z], 0.));
        if goal.is_some() {
            wing.yaw = libm::atan2(at[0] - foe.x, at[1] - foe.z);
        }
        let moved = fly(self, foe, wing, at, self.pace(foe, true) * haste, dt);
        foe.status = if moved { Status::Walk } else { Status::Idle };
        foe.shrike = Some(wing);
        moved
    }

    fn shrike_fall(&mut self, foe: &mut Enemy, wing: &mut Shrike, dt: f64) {
        if wing.progress >= 1. {
            return;
        }
        let floor = match &self.land {
            Some(land) if land.height(foe.x, foe.z) > foe.lift => land.floor_at(foe.x, foe.z, foe.lift, 0.),
            _ => self.under(foe.x, foe.z, foe.lift),
        };
        let speed = 1.6 + 16. * foe.age;
        foe.lift = max(floor, foe.lift - speed * dt);
        if foe.lift > floor + 0.001 {
            wing.progress = min(0.98, wing.progress + dt * 1.4);
            return;
        }
        wing.progress = 1.;
        foe.lift = floor;
        self.stain(foe.x, foe.z, Stain::Ichor, 0.66);
        let offset = floor - self.footing(foe.x, foe.z);
        if let Some(mark) = self.marks.last_mut() {
            // A negative level preserves a landing on the soil under a bridge.
            mark.level = offset;
        }
        self.burst([foe.x, self.soles(foe) + 0.09, foe.z], "#ae362e", 8, 1.6);
    }

    pub(crate) fn fly_shrike(&mut self, index: usize, foe: &mut Enemy, dt: f64) {
        if foe.t < 0. {
            foe.appearance = 0.;
            return;
        }
        let Some(mut wing) = foe.shrike else { return };
        let halted = self.undergo(foe, dt);
        if foe.hp <= 0. {
            if wing.phase != Phase::Death {
                wing.die();
            }
            if !foe.ordeal.aloft() && foe.ordeal.gone.is_none() {
                self.shrike_fall(foe, &mut wing, dt);
            }
            foe.shrike = Some(wing);
            return;
        }
        if halted || foe.stagger.is_some_and(|at| self.t - at < 0.48) {
            wing.enter(Phase::Stun);
            foe.status = Status::Idle;
            foe.cool = 1.1;
            foe.shrike = Some(wing);
            return;
        }
        foe.cool = max(0., foe.cool - dt);
        // A wounded charger leaves Attack immediately. A patrol order must not
        // clear its stun or skip the recovery delay when the victim disappears.
        if wing.phase != Phase::Stun && !self.roused(index, foe, dt) {
            return;
        }
        let tune = wing.strain();
        // The melee proxy is just outside the hull. A finite bolt aimed there would
        // stop short of the armour, so lock onto the centre and sweep to first contact.
        let mark = match self.occupied_hull() {
            Some(car) => car.point([0., car.frame.size()[1] * 0.5, 0.]),
            None => target(self.player),
        };
        let from = [foe.x, foe.lift + CORE, foe.z];
        let (dx, dz) = (mark[0] - foe.x, mark[2] - foe.z);
        let far = max(0.01, hypot(&[dx, dz]));
        let side = if foe.id.is_multiple_of(2) { 1. } else { -1. };
        let lean = foe.t * 0.92 + f64::from(foe.id) * 4.71;
        let out = side * (3.2 + libm::cos(lean) * 2.3 + 24. * foe.hurt);
        let offset = tune.reach + libm::sin(lean) * 1.8;
        let goal = [mark[0] + (dz * out - dx * offset) / far, mark[2] - (dx * out + dz * offset) / far];
        match wing.phase {
            Phase::Cruise | Phase::Recover => {
                wing.track(from, mark);
                let recovering = wing.phase == Phase::Recover;
                if recovering {
                    wing.progress = unit(wing.progress + dt / 0.68);
                    if wing.progress >= 1. {
                        wing.enter(Phase::Cruise);
                    }
                }
                let ready = !recovering
                    && foe.cool <= 0.
                    && self.player.hp > 0.
                    && foe.lift - flight_floor(self, foe) > 1.65
                    && far <= tune.reach + 5.
                    && (mark[1] - from[1]).abs() < 10.
                    && sees(self, from, mark);
                if ready {
                    wing.enter(Phase::Charge);
                    foe.status = Status::Attack;
                    self.enemy_voice("shrikeCharge", "flickerCharge", foe.x, foe.z);
                } else {
                    let stride = if recovering { 1.27 } else { 1. };
                    fly(self, foe, wing, goal, tune.pace * stride, dt);
                    foe.status = Status::Walk;
                }
            }
            Phase::Charge => {
                wing.progress = unit(wing.progress + dt / tune.windup);
                if wing.progress < LOCK && sees(self, from, mark) {
                    wing.track(from, mark);
                }
                if wing.progress >= 1. {
                    self.enemy_voice("shrikeFire", "flickerFire", foe.x, foe.z);
                    wing.enter(Phase::Fire);
                }
            }
            Phase::Fire => {
                if wing.bolt(self, foe, from, dt) {
                    wing.enter(Phase::Recover);
                    foe.status = Status::Walk;
                    foe.cool = if self.land.is_none() { tune.rest + 1.2 } else { tune.rest };
                }
            }
            Phase::Stun => {
                wing.progress = unit(wing.progress + dt / 0.64);
                if wing.progress >= 1. {
                    wing.enter(Phase::Recover);
                    foe.cool = 1.15;
                }
            }
            Phase::Death => {}
        }
        foe.shrike = Some(wing);
    }
}

// Membranes are decorative. Use the same torso location as the rendered shot.
pub(crate) fn target_body(x: f64, h: f64, depth: f64, dist: f64, assist: bool) -> Option<crate::fire::Struck> {
    let margin = if assist { 0.09 + min(dist, 16.) * 0.012 } else { 0. };
    let across = x / (0.57 + margin);
    let rise = (h - CORE) / (CORE + margin);
    (across * across + rise * rise <= 1.).then_some(crate::fire::Struck {
        dist: depth,
        part: None,
        shield: false,
        point: None,
    })
}

impl Run {
    // Convert an existing patrol slot. Never enlarge a group or draw again
    // from the mission stream. A roof above the spawn rules out the flight.
    pub(crate) fn try_shrike(&mut self, level: usize, seed: u32) {
        let draw = seed.rotate_left(13) ^ self.n.wrapping_mul(0x9e37_79b9);
        let limit = [0, 2, 3, 4, 5][level];
        if draw % 100 >= [0, 45, 65, 82, 100][level]
            || self.host.iter().filter(|foe| foe.hp > 0. && foe.shrike.is_some()).count() >= limit
        {
            return;
        }
        let Some(foe) = self.host.last_mut() else { return };
        let (x, z, rank) = (foe.x, foe.z, foe.rank);
        if self.land.as_ref().is_none_or(|land| land.ceiling(x, z, 0.55, land.height(x, z)).is_finite()) {
            return;
        }
        foe.shrike = Some(Shrike::new(((draw >> 12) % 3) as u8));
        foe.cool = 1.4 + f64::from(draw & 255) / 256.;
        self.promote(self.host.len() - 1, rank);
    }
}

#[cfg(test)]
mod tests;
