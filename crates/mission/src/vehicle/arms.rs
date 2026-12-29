//! Vehicle guns use the same mount, stock and firing cycle in crew and commander hands.

mod flight;
mod laying;

use super::{Frame, MEERKAT_SCALE, Turret, Vehicle};
use crate::conquest::{Conquest, Reservist, Side};
use crate::json::Writer;
use crate::maths::{angle, clamp, hypot, max, min};
use crate::ordnance::ranks::{STOCK, at};
use crate::ordnance::sight::{Met, dot, unit_of};
use crate::run::Run;
use core::f64::consts::PI;

/// How long a round flies before it is lost, and how far ahead of itself it feels.
const FLIES: f64 = 4.;
const FEELS: f64 = 0.13;
/// What a round of the autocannon takes of a creature and of a hull.
const SLUG: [f64; 2] = [2.2, 8.];
/// A narrower, faster shot for picking off targets from the Mastiff's shoulder.
const REPEATER: [f64; 2] = [3.2, 12.];
/// The Mastiff trades the autocannon's bite against armour for twice its rate of fire.
const BULLET: [f64; 2] = [1.5, 3.2];
/// How far off a vehicle's gun is heard.
const HEARD: f64 = 70.;
/// Seconds between two clicks of a gun with nothing left.
const CLICKS: f64 = 0.6;
/// How fast a squadmate turns the Panther's gun, radians a second.
const SWINGS: f64 = 2.6;

/// Which gun or supply rack a vehicle carries.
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
    Repeater,
    Siege,
    Salvo,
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
    pub(crate) const fn suppresses(self) -> bool {
        matches!(self, Self::Roof | Self::Machine | Self::Repeater | Self::Autocannon)
    }

    pub(crate) const fn frame(self) -> Frame {
        match self {
            Self::Roof | Self::Rack => Frame::Panther,
            Self::Autocannon | Self::Cannon | Self::Launcher => Frame::Meerkat,
            Self::Machine | Self::Repeater | Self::Siege | Self::Salvo => Frame::Mastiff,
        }
    }

    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Roof => "roof",
            Self::Machine => "machine",
            Self::Repeater => "repeater",
            Self::Siege => "siege",
            Self::Salvo => "salvo",
            Self::Autocannon => "auto",
            Self::Cannon => "cannon",
            Self::Launcher => "launcher",
            Self::Rack => "rack",
        }
    }

    /// Each vehicle brings its entire supply. The Panther, autocannon and cannon use Helldivers 2's figures.
    /// The launcher holds eight of the Lobber's drums. The Mastiff's machine gun carries twenty seconds of fire.
    const fn rounds(self) -> u32 {
        match self {
            Self::Roof => 600,
            Self::Machine => 240,
            Self::Repeater => 120,
            Self::Siege => 20,
            Self::Salvo => 36,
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
            // As on the machine gun, keep each cycle on the intended tick (12, 144 and 27 ticks).
            Self::Repeater => Gun {
                speed: 195.,
                gap: 0.2 - 1e-9,
                heat: 0.124,
                cool: 0.36,
                kick: 0.25,
                stray: 0.0018,
                shake: 0.075,
                barrel: 2.64,
                ..Self::Autocannon.gun()
            },
            Self::Siege => Gun {
                speed: 125.,
                gap: 2.4 - 1e-9,
                kick: 2.2,
                stray: 0.015,
                shake: 0.4,
                barrel: 2.88,
                ..Self::Cannon.gun()
            },
            Self::Salvo => Gun {
                speed: 34.,
                gap: 0.45 - 1e-9,
                kick: 0.43,
                stray: 0.007,
                shake: 0.13,
                barrel: 2.12,
                ..Self::Launcher.gun()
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

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Trigger {
    Pilot(usize),
    Crew(Side),
    /// An allied crew against the Lattice. No personal credit, even if a commander boards in flight.
    Relief,
}

/// A round of a Meerkat or a Mastiff on its way.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Round {
    id: u32,
    /// The seat of the commander who fired it, and the vehicle it left.
    pub by: Trigger,
    car: u32,
    arms: Arms,
    at: [f64; 3],
    speed: [f64; 3],
    born: f64,
}

impl Round {
    /// A near miss is judged at the projectile, never from a gunner's private target.
    pub(crate) fn passing(&self) -> Option<([f64; 3], Side)> {
        let side = match self.by {
            Trigger::Crew(side) => side,
            Trigger::Pilot(_) | Trigger::Relief => Side::Ours,
        };
        self.arms.suppresses().then_some((self.at, side))
    }
}

/// What a round met.
#[derive(Clone, Copy, Debug)]
enum Struck {
    Land(Met),
    Barrier(usize),
    Hull(u32),
    Body(usize),
    Section(Reservist),
    Squad(u32),
}

/// Three axes, right, up and back, turned to a heading, a tilt of the nose and a roll.
pub(crate) fn axes(yaw: f64, pitch: f64, roll: f64) -> [[f64; 3]; 3] {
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
    /// A field crew may carry its running gear separately. The armament stays with the hull.
    pub(crate) fn arms(&self) -> Option<Arms> {
        self.field_arms.or_else(|| self.roam.filter(|gear| !gear.pursuit).map(|roam| roam.arms))
    }

    pub(crate) fn fitted(&self) -> Arms {
        self.arms().unwrap_or_else(|| self.frame.standard())
    }

    /// The rounds it has left, of how many it came with.
    pub(crate) fn rounds(&self) -> [u32; 2] {
        let all = self.fitted().stock(self.roam.map_or(1, |roam| roam.rank));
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

    /// How its hull moves, for what leaves it.
    pub(crate) fn carries(&self) -> [f64; 3] {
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
        let car = self.car(id).filter(|car| car.intact())?;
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
        self.launch_round(car, Trigger::Pilot(self.seat), None);
    }

    pub(crate) fn launch_round(&mut self, car: &Vehicle, by: Trigger, field: Option<&mut Conquest>) {
        let Some(arms) = car.arms().filter(|arms| arms.gun().speed > 0.) else { return };
        let mut gun = arms.gun();
        if arms.frame() == Frame::Mastiff {
            let pace = hypot(&[car.motion.speed, car.motion.slip]);
            // Setting both legs takes most of the siege gun's recoil and steadies its long barrel.
            let (spread, recoil) = if !car.braced() {
                (1. + 0.12 * pace, 1.)
            } else if arms == Arms::Siege {
                (0.1, 0.2)
            } else {
                (0.32, 0.4)
            };
            gun.stray *= spread * (1. + 0.5 * car.turret.heat);
            gun.shake *= recoil;
            gun.kick *= recoil;
        }
        let (from, [right, up, back]) = (car.muzzle(), car.trunnion().1);
        let [a, b] = [0; 2].map(|_| (self.draw_fire() - 0.5) * 2. * gun.stray);
        let line = unit_of(core::array::from_fn(|i| right[i] * a + up[i] * b - back[i]));
        let hull = car.carries();
        self.works.serial += 1;
        let round = Round {
            id: self.works.serial,
            by,
            car: car.id,
            arms,
            at: from,
            speed: core::array::from_fn(|i| line[i] * gun.speed + 0.5 * hull[i]),
            born: self.t,
        };
        if let Some((at, struck)) = self.obstructed(car, by == Trigger::Crew(Side::Theirs), field.as_deref()) {
            self.round_lands(&round, at, line, struck, field);
        } else {
            self.works.rounds.push(round);
        }
        self.sound_at(gun.fx, from[0], from[2]);
        self.works.noises.push((from, HEARD));
        if matches!(by, Trigger::Pilot(_)) {
            self.recoil = match arms {
                Arms::Cannon | Arms::Siege => 1.,
                Arms::Repeater => min(1., self.recoil + 0.5),
                Arms::Salvo => min(1., self.recoil + 0.65),
                _ => min(1., self.recoil + 0.4),
            };
            self.shake = max(self.shake, gun.shake);
        }
        // A field tank keeps its suspension with the driver. Its crew applies this kick in drives_on.
        if let Some(car) = self.car(car.id) {
            car.kick(gun.kick);
        }
    }

    pub(crate) fn write_rounds(&self, out: &mut Writer<'_>) {
        if self.works.rounds.is_empty() {
            return;
        }
        out.open("rounds", "[");
        for round in &self.works.rounds {
            out.open("", "{");
            out.whole("id", round.id);
            out.whole("car", round.car);
            out.text("arms", round.arms.name());
            out.list("at", &round.at);
            out.list("speed", &round.speed);
            out.number("born", round.born);
            out.close("}");
        }
        out.close("]");
    }
}
