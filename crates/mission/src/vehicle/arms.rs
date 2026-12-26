//! The guns of the vehicles a commander calls down, as their trials had them: each stands on its hull however the hull
//! tilts, and the Meerkat's and Mastiff's rounds fly, with weight, until they meet something.

use super::turret::way;
use super::{Frame, MEERKAT_SCALE, Turret, Vehicle};
use crate::casualty::Blast as Source;
use crate::destruction::collapse::ROUND;
use crate::json::Writer;
use crate::maths::{angle, clamp, hypot, max, min, mix};
use crate::ordnance::blast::{girth, height};
use crate::ordnance::lobber::{Burst, GRENADE, SHELL};
use crate::ordnance::ranks::{STOCK, at};
use crate::ordnance::sight::{Met, along, dot, meets, unit_of};
use crate::run::Run;
use core::f64::consts::{FRAC_PI_4, PI};

/// How long a round flies before it is lost, and how far ahead of itself it feels.
const FLIES: f64 = 4.;
const FEELS: f64 = 0.13;
/// What a round of the autocannon takes of a creature, and of a hull, and the scoop it leaves in soil.
const SLUG: [f64; 2] = [2.2, 8.];
/// The Mastiff trades the autocannon's bite against armour for twice its rate of fire.
const BULLET: [f64; 2] = [1.5, 3.2];
/// How far off a vehicle's gun is heard.
const HEARD: f64 = 70.;
/// Seconds between two clicks of a gun with nothing left.
const CLICKS: f64 = 0.6;
/// How fast a squadmate turns the Panther's gun, radians a second.
const SWINGS: f64 = 2.6;

/// Which gun a called vehicle carries.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Arms {
    /// The Panther's, on its roof.
    Roof,
    Autocannon,
    Cannon,
    Launcher,
    /// None: a Panther with supplies on its tail in place of a turret, for whoever is beside it.
    Rack,
    /// The Mastiff's right arm, held steady with the left.
    Machine,
}
/// The covered ring on the roof of a Panther without a turret, as `Mount::house` has a turret.
pub(crate) const RACK: [f64; 3] = [0.7, -0.18, 0.7];

/// One gun's own numbers.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Gun {
    /// How fast a round leaves, and how fast it falls. A round that does not fall is there at once.
    pub speed: f64,
    drop: f64,
    /// Seconds between rounds, the heat each adds, what a second cools, where it jams and where it works again.
    pub gap: f64,
    pub heat: f64,
    pub cool: f64,
    pub jams: f64,
    pub clears: f64,
    /// How hard it rocks the hull, how far a round strays and how hard it shakes the view.
    pub kick: f64,
    stray: f64,
    pub shake: f64,
    /// From where it tilts to the muzzle.
    pub barrel: f64,
    pub fx: &'static str,
}

impl Arms {
    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Roof => "roof",
            Self::Machine => "machine",
            Self::Autocannon => "auto",
            Self::Cannon => "cannon",
            Self::Launcher => "launcher",
            Self::Rack => "rack",
        }
    }

    /// Each vehicle brings its entire supply. The Panther, autocannon and cannon use Helldivers 2's figures.
    /// The launcher holds eight of the Lobber's drums. The Mastiff carries twenty seconds of fire plus cooling time.
    const fn rounds(self) -> u32 {
        match self {
            Self::Roof => 600,
            Self::Machine => 240,
            Self::Autocannon => 200,
            Self::Cannon => 31,
            Self::Launcher => 48,
            Self::Rack => 8,
        }
    }

    /// As many as that for a vehicle called at a rank.
    pub(crate) fn stock(self, rank: u32) -> u32 {
        (f64::from(self.rounds()) * at(STOCK, rank)) as u32
    }

    pub(crate) const fn gun(self) -> Gun {
        match self {
            Self::Roof | Self::Rack => Gun {
                speed: 0.,
                drop: 0.,
                gap: 0.135,
                heat: 0.128,
                cool: 0.44,
                jams: 0.97,
                clears: 0.54,
                kick: 0.,
                stray: 0.,
                shake: 0.,
                barrel: 1.62,
                fx: "turretShot",
            },
            Self::Machine => Gun {
                speed: 235.,
                drop: 6.,
                // Exactly five ticks. The last subtraction can otherwise leave a fraction of a nanosecond.
                gap: 1. / 12. - 1e-9,
                heat: 0.041,
                cool: 0.24,
                jams: 0.9999,
                clears: 0.34,
                kick: 0.072,
                stray: 0.005,
                shake: 0.035,
                barrel: 2.36,
                fx: "mastiffShot",
            },
            Self::Autocannon => Gun {
                speed: 150.,
                drop: 4.,
                gap: 0.17,
                heat: 0.09,
                cool: 0.42,
                jams: 0.9999,
                clears: 0.3,
                kick: 0.16,
                stray: 0.0035,
                shake: 0.06,
                barrel: 1.44 * MEERKAT_SCALE,
                fx: "autocannon",
            },
            Self::Cannon => Gun {
                speed: 120.,
                drop: 6.,
                gap: 2.1,
                heat: 0.,
                cool: 1.,
                jams: 1.,
                clears: 1.,
                kick: 1.7,
                stray: 0.,
                shake: 0.3,
                barrel: 1.66 * MEERKAT_SCALE,
                fx: "cannon",
            },
            Self::Launcher => Gun {
                speed: 30.,
                drop: 16.,
                gap: 0.62,
                heat: 0.19,
                cool: 0.26,
                jams: 0.9999,
                clears: 0.3,
                kick: 0.34,
                stray: 0.006,
                shake: 0.1,
                barrel: 0.76 * MEERKAT_SCALE,
                fx: "launcher",
            },
        }
    }
}

/// A round of the Meerkat's on its way.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Round {
    id: u32,
    /// The seat of the commander who fired it, and the vehicle it left.
    pub by: usize,
    car: u32,
    arms: Arms,
    at: [f64; 3],
    speed: [f64; 3],
    born: f64,
}

/// What a round met.
#[derive(Clone, Copy, Debug)]
enum Struck {
    Land(Met),
    Hull(u32),
    Body(usize),
}

/// Three axes, right, up and back, turned to a heading, a tilt of the nose and a roll.
fn axes(yaw: f64, pitch: f64, roll: f64) -> [[f64; 3]; 3] {
    let ([sa, ca], [sp, cp], [sr, cr]) = (turn(yaw), turn(pitch), turn(roll));
    let heading = [[ca, 0., sa], [0., 1., 0.], [-sa, 0., ca]];
    let nose = [[1., 0., 0.], [0., cp, sp], [0., -sp, cp]];
    let bank = [[cr, sr, 0.], [-sr, cr, 0.], [0., 0., 1.]];
    on(on(heading, nose), bank)
}
fn turn(by: f64) -> [f64; 2] {
    [libm::sin(by), libm::cos(by)]
}
/// A place given along three axes, along the world's.
fn moved(by: [[f64; 3]; 3], [x, y, z]: [f64; 3]) -> [f64; 3] {
    core::array::from_fn(|i| by[0][i] * x + by[1][i] * y + by[2][i] * z)
}
/// Axes that stand on other axes.
fn on(under: [[f64; 3]; 3], over: [[f64; 3]; 3]) -> [[f64; 3]; 3] {
    over.map(|axis| moved(under, axis))
}

/// The tilt that throws a round onto a point, by the low way, or as far as it goes.
fn arc(from: [f64; 3], to: [f64; 3], Gun { speed, drop, .. }: Gun) -> f64 {
    let (far, high) = (max(0.5, hypot(&[to[0] - from[0], to[2] - from[2]])), to[1] - from[1]);
    let square = speed * speed;
    let under = square * square - drop * (drop * far * far + 2. * high * square);
    if under < 0. { FRAC_PI_4 } else { libm::atan((square - roots::sqrt(under)) / (drop * far)) }
}

impl Turret {
    /// A moment of a called vehicle's gun cooling and loading, by its own numbers.
    pub(super) fn cools(&mut self, gun: Gun, dt: f64) {
        self.wait = max(0., self.wait - dt);
        // One that has jammed takes its time.
        let slow = if self.locked && gun.clears < gun.jams { 0.8 } else { 1. };
        self.heat = max(0., self.heat - gun.cool * slow * dt);
        self.locked &= self.heat > gun.clears;
    }

    /// Fires a round if the gun is ready. True when one left the barrel.
    pub(super) fn fires(&mut self, gun: Gun, now: f64) -> bool {
        if self.locked || self.wait > 0. {
            return false;
        }
        (self.wait, self.fired) = (gun.gap, Some(now));
        self.heat = min(1.2, self.heat + gun.heat);
        self.locked = self.heat > gun.jams;
        true
    }
}

impl Vehicle {
    /// The gun it carries where a commander called it down.
    pub(crate) fn arms(&self) -> Option<Arms> {
        self.roam.map(|roam| roam.arms)
    }

    /// The rounds it has left, of how many it came with.
    pub(crate) fn rounds(&self) -> [u32; 2] {
        let own = match self.frame {
            Frame::Panther => Arms::Roof,
            Frame::Meerkat => Arms::Cannon,
            Frame::Mastiff => Arms::Machine,
        };
        let all = self.arms().unwrap_or(own).stock(self.roam.map_or(1, |roam| roam.rank));
        [all.saturating_sub(self.turret.spent), all]
    }

    /// The gun can rest on the legs only when the feet have taken the load.
    pub(super) fn braced(&self) -> bool {
        self.frame == Frame::Mastiff
            && self.motion.braking > 0.9
            && self.roam.is_some_and(|roam| roam.settled(self, 0.24))
    }

    /// Its hull's own right, up and back.
    pub(super) fn body(&self) -> [[f64; 3]; 3] {
        axes(self.yaw, self.motion.pitch, self.motion.roll)
    }

    /// Where a gun on a tilted hull tilts itself, and the gun's own right, up and back.
    pub(super) fn trunnion(&self) -> ([f64; 3], [[f64; 3]; 3]) {
        let (mount, body) = (self.frame.mount(), self.body());
        let head = on(body, axes(angle(self.turret.yaw - self.yaw), 0., 0.));
        let ring = moved(body, mount.ring);
        let joint = moved(head, core::array::from_fn(|i| mount.joint[i] - mount.ring[i]));
        let at = [self.x + ring[0] + joint[0], self.y + ring[1] + joint[1], self.z + ring[2] + joint[2]];
        (at, on(head, axes(0., self.turret.pitch, 0.)))
    }

    /// How far a gun on its hull, however that stands, is turned and tilted to point along a line of the world. One
    /// that cannot tilt so far still points the way the line goes over the ground.
    fn on_hull(&self, line: [f64; 3]) -> [f64; 2] {
        let (body, mount) = (self.body(), self.frame.mount());
        let [x, y, z] = body.map(|axis| dot(line, axis));
        let (yaw, tilt) = (libm::atan2(x, -z), libm::atan2(y, hypot(&[x, z])));
        let held = clamp(tilt, mount.low, mount.high);
        if (held - tilt).abs() < 1e-9 {
            return [yaw, tilt];
        }
        // Turned at that tilt, the gun crosses the upright plane the line lies in twice: the one ahead is wanted.
        let [across, up, back] = body.map(|axis| dot([line[2], 0., -line[0]], axis));
        let middle = libm::atan2(back, across);
        let off = libm::asin(clamp(-up * libm::tan(held) / hypot(&[across, back]), -1., 1.));
        let ahead = |yaw: f64| {
            let way = on(body, axes(yaw, held, 0.))[2];
            -way[0] * line[0] - way[2] * line[2]
        };
        let (one, other) = (middle + off, middle + PI - off);
        [if ahead(one) > ahead(other) { one } else { other }, held]
    }

    /// Points the Panther's gun straight at a point, as far as it tilts, however the hull stands.
    pub(super) fn point_at(&mut self, at: [f64; 3]) {
        let mount = self.frame.mount();
        let ring = moved(self.body(), mount.ring);
        let [aside, _] = self.on_hull([at[0] - self.x - ring[0], at[1] - self.y - ring[1], at[2] - self.z - ring[2]]);
        self.turret.yaw = angle(self.yaw + aside);
        // Where it tilts goes round with the turret.
        let joint = self.trunnion().0;
        [_, self.turret.pitch] = self.on_hull(core::array::from_fn(|i| at[i] - joint[i]));
    }

    /// Turns the Panther's gun to a point as fast as a squadmate does. How far off it still points, radians.
    pub(crate) fn swings(&mut self, at: [f64; 3], dt: f64) -> f64 {
        let (was, most) = (self.turret, SWINGS * dt);
        self.point_at(at);
        self.turret.yaw = angle(was.yaw + clamp(angle(self.turret.yaw - was.yaw), -most, most));
        self.turret.pitch = was.pitch + clamp(self.turret.pitch - was.pitch, -most, most);
        let (muzzle, way) = (self.muzzle(), self.gun().1);
        libm::acos(clamp(dot(unit_of(core::array::from_fn(|i| at[i] - muzzle[i])), way), -1., 1.))
    }

    /// Turns the Meerkat's turret and tilts its gun for a moment, so that a round would come down on a point.
    pub(super) fn lay(&mut self, at: [f64; 3], dt: f64) {
        let Some(gun) = self.arms().map(Arms::gun) else { return };
        let (mount, joint) = (self.frame.mount(), self.trunnion().0);
        // The stabiliser leads out the part of the walk the bullet carries. Keep aiming from the real shoulder,
        // including the right arm's offset, as the upper body traverses.
        let muzzle = self.muzzle();
        let at = if self.frame == Frame::Mastiff {
            let flight = hypot(&core::array::from_fn::<_, 3, _>(|i| at[i] - muzzle[i])) / gun.speed;
            along(at, self.carries(), -0.5 * flight)
        } else {
            at
        };
        let look = way(libm::atan2(at[0] - joint[0], joint[2] - at[2]), arc(muzzle, at, gun));
        let [yaw, pitch] = self.on_hull(look);
        let aside = angle(self.turret.yaw - self.yaw);
        let rate = clamp(angle(yaw - aside) * 13., -mount.traverse, mount.traverse);
        let Some(roam) = &mut self.roam else { return };
        roam.traverse = mix(roam.traverse, rate, 1. - libm::exp(-dt * 18.));
        self.turret.yaw = angle(self.turret.yaw + roam.traverse * dt);
        let rise = pitch - self.turret.pitch;
        self.turret.pitch += clamp(rise * 14., -mount.tilt, mount.tilt) * dt;
    }

    /// How its hull moves, for what leaves it.
    fn carries(&self) -> [f64; 3] {
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        let (ahead, side) = (self.motion.speed, self.motion.slip);
        let up = self.roam.map_or(0., |roam| roam.springs.vy);
        [sin * ahead + cos * side, up, sin * side - cos * ahead]
    }
}

impl Run {
    /// A commander's finger on a vehicle's trigger. Nothing in the field brings it more rounds than it carries. The
    /// vehicle as it is once a round has left it, if one did.
    pub(crate) fn pull(&mut self, id: u32) -> Option<Vehicle> {
        let now = self.t;
        let car = self.car(id)?;
        if car.rounds()[0] == 0 {
            if car.turret.wait <= 0. {
                car.turret.wait = CLICKS;
                self.sound("dryClick");
            }
            return None;
        }
        if !car.fire(now) {
            return None;
        }
        car.turret.spent += 1;
        let car = *car;
        if car.rounds()[0] == 0 {
            self.advise("Out of ammo");
        }
        Some(car)
    }

    /// A round leaves the gun, and the hull rocks with it.
    pub(super) fn shell(&mut self, car: &Vehicle) {
        let Some(arms) = car.arms() else { return };
        let mut gun = arms.gun();
        if arms == Arms::Machine {
            let pace = hypot(&[car.motion.speed, car.motion.slip]);
            let braced = car.braced();
            let spread = if braced { 0.32 } else { 1. + 0.12 * pace };
            gun.stray *= spread * (1. + 0.5 * car.turret.heat);
            if braced {
                gun.shake *= 0.4;
                gun.kick *= 0.4;
            }
        }
        let (from, [right, up, back]) = (car.muzzle(), car.trunnion().1);
        let [a, b] = [0; 2].map(|_| (self.draw_fire() - 0.5) * 2. * gun.stray);
        let line = unit_of(core::array::from_fn(|i| right[i] * a + up[i] * b - back[i]));
        let hull = car.carries();
        self.works.serial += 1;
        let round = Round {
            id: self.works.serial,
            by: self.seat,
            car: car.id,
            arms,
            at: from,
            speed: core::array::from_fn(|i| line[i] * gun.speed + 0.5 * hull[i]),
            born: self.t,
        };
        if let Some((at, struck)) = self.obstructed(car) {
            self.round_lands(&round, at, line, struck);
        } else {
            self.works.rounds.push(round);
        }
        self.sound_at(gun.fx, from[0], from[2]);
        self.works.noises.push(([from[0], from[2]], HEARD));
        self.recoil = if arms == Arms::Cannon { 1. } else { min(1., self.recoil + 0.4) };
        self.shake = max(self.shake, gun.shake);
        if let Some(car) = self.car(car.id) {
            car.kick(gun.kick);
        }
    }

    /// The arm can reach over low cover, but it may never fire through a wall between the shoulder and the muzzle.
    fn obstructed(&self, car: &Vehicle) -> Option<([f64; 3], Struck)> {
        if car.frame != Frame::Mastiff {
            return None;
        }
        let (joint, way) = car.gun();
        let (far, struck) = self.round_meets(car.id, joint, way, car.frame.mount().barrel)?;
        Some((along(joint, way, far), struck))
    }

    /// One tick of every round in the air, each in the turn of whoever fired it.
    pub(crate) fn fly_rounds(&mut self, dt: f64) {
        for mut round in core::mem::take(&mut self.works.rounds) {
            if self.as_commander(round.by, |run| (0..2).all(|_| run.round_flies(&mut round, dt / 2.))) {
                self.works.rounds.push(round);
            }
        }
    }

    fn round_flies(&mut self, round: &mut Round, dt: f64) -> bool {
        let (line, step) = (unit_of(round.speed), hypot(&round.speed) * dt);
        if let Some((far, struck)) = self.round_meets(round.car, round.at, line, step + FEELS) {
            self.round_lands(round, along(round.at, line, far), line, struck);
            return false;
        }
        round.at = along(round.at, round.speed, dt);
        round.speed[1] -= round.arms.gun().drop * dt;
        self.t - round.born < FLIES
    }

    /// The first thing on a round's way, how far off. It passes the squad by.
    fn round_meets(&self, car: u32, from: [f64; 3], line: [f64; 3], step: f64) -> Option<(f64, Struck)> {
        let met = self.met(from, line, step);
        let mut best = met.map(|met| (met.far, Struck::Land(met)));
        let far = |best: &Option<(f64, Struck)>| best.as_ref().map_or(step, |(far, _)| *far);
        for other in self.vehicles.iter().filter(|other| other.id != car) {
            if let Some(contact) = other.intercept(from, line, far(&best)) {
                best = Some((contact.at, Struck::Hull(other.id)));
            }
        }
        for (index, foe) in self.host.iter().enumerate() {
            if foe.hp <= 0. || foe.phased() || foe.t < 0. || foe.ordeal.gone.is_some() {
                continue;
            }
            let foot = [foe.x, self.footing_of(index) + foe.ordeal.up(), foe.z];
            if let Some(at) = meets(from, line, foot, girth(foe.kind) * 1.1, height(foe.kind) * 1.12, far(&best)) {
                best = Some((at, Struck::Body(index)));
            }
        }
        best
    }

    fn round_lands(&mut self, round: &Round, at: [f64; 3], line: [f64; 3], struck: Struck) {
        let back = line.map(|part| -part);
        let met = if let Struck::Land(met) = struck { Some(met) } else { None };
        let face = met.map_or(back, |met| self.facing_of(&met));
        match round.arms {
            Arms::Roof | Arms::Rack => {}
            Arms::Cannon => self.lob_bursts(Burst { at, way: face, met, line }, &SHELL),
            Arms::Launcher => self.lob_bursts(Burst { at, way: face, met, line }, &GRENADE),
            Arms::Machine | Arms::Autocannon => {
                let [body, hull] = if round.arms == Arms::Machine { BULLET } else { SLUG };
                match struck {
                    Struck::Body(index) => {
                        self.round_in(index, body, line, Source::Local);
                        self.happened("roundFlesh", at, line, "flesh", 0.);
                    }
                    Struck::Hull(id) => {
                        self.hit_hull(id, hull, at, true);
                        self.happened("roundHit", at, back, "steel", 0.);
                    }
                    Struck::Land(met) => {
                        let on = self.stuff_of(&met);
                        if met.solid.is_some() {
                            self.shoot_land(along(at, line, -0.5), line, 1.5, 2);
                            if round.arms == Arms::Autocannon {
                                self.pummel(at, ROUND);
                            }
                        }
                        self.happened("roundHit", at, face, on, 0.);
                    }
                }
            }
        }
    }

    /// Where a round fired now would come down, which is not yet where its gunner looks.
    pub(super) fn falls_on(&self, car: &Vehicle) -> Option<[f64; 3]> {
        let gun = car.arms().map(Arms::gun).filter(|gun| gun.speed > 0.)?;
        if let Some((at, _)) = self.obstructed(car) {
            return Some(at);
        }
        let mut at = car.muzzle();
        let mut speed = car.gun().1.map(|part| part * gun.speed);
        if car.frame == Frame::Mastiff {
            speed = along(speed, car.carries(), 0.5);
        }
        let step = if gun.speed > 60. { 0.045 } else { 0.07 };
        for _ in 0..44 {
            let (line, far) = (unit_of(speed), hypot(&speed) * step);
            if let Some((far, _)) = self.round_meets(car.id, at, line, far) {
                return Some(along(at, line, far));
            }
            at = along(at, speed, step);
            speed[1] -= gun.drop * step;
        }
        Some(at)
    }

    pub(crate) fn write_rounds(&self, out: &mut Writer<'_>) {
        if self.works.rounds.is_empty() {
            return;
        }
        out.open("rounds", "[");
        for round in &self.works.rounds {
            out.open("", "{");
            out.whole("id", round.id);
            out.text("arms", round.arms.name());
            out.list("at", &round.at);
            out.list("speed", &round.speed);
            out.number("born", round.born);
            out.close("}");
        }
        out.close("]");
    }
}
