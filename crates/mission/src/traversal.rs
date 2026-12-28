//! First-person traversal. The 20 Hz poses of Traversal v5 run on the same 60 Hz clock in the room and
//! on the page. Contact, charge and the position of both feet are gameplay state. A view never moves a pilot.

use crate::events::Command;
use crate::json::Writer;
use crate::land::{BODY, STEP};
use crate::maths::{angle, clamp, ease, hypot, max, min, mix};
use crate::ordnance::ranks::{BOOST_STAMINA, BOOST_TICKS, at};
use crate::parts::Action;
use crate::run::Run;
use crate::support::BOOST;
use crate::tick::DT;

mod brace;
mod flight;
pub(crate) mod grip;

pub use flight::{BOOST_CONTACT, GRAVITY, boost_rise};
use flight::{JUMP_SPEED, TAKEOFF};

pub(crate) const RADIUS: f64 = 0.23;
const STANCE: [(f64, f64); 5] = [(0., 0.), (RADIUS, 0.), (-RADIUS, 0.), (0., RADIUS), (0., -RADIUS)];
/// Expressed in simulation ticks. Keep the draw and horizon envelopes in arms/traversal.ts aligned.
const MANTLE: u32 = 30;
const CLIMB: u32 = 50;
/// A lip higher than this over the feet is climbed to. A lower one is swung over.
const HIGH: f64 = 1.35;
/// A slide's ticks. The views in arms/traversal.ts and crew/travelPose.ts play over the same.
const SLIDE: u32 = 75;
/// How fast a slide turns toward where the pilot looks, in radians a second.
const SLIDE_TURN: f64 = 1.8;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Travel {
    Ground,
    Jump,
    Slide,
    Mantle,
    Climb,
    Boost,
    Fall,
}

impl Travel {
    const fn name(self) -> &'static str {
        match self {
            Self::Ground => "ground",
            Self::Jump => "jump",
            Self::Slide => "slide",
            Self::Mantle => "mantle",
            Self::Climb => "climb",
            Self::Boost => "boost",
            Self::Fall => "fall",
        }
    }
}

/// Time and contact data for a single move. A motion always ends on the current floor, including when
/// cover breaks while a player stands on it. A checkpoint resets motion while the profile keeps the pack.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Motion {
    pub kind: Travel,
    pub tick: u32,
    /// Keep contact separate from the airborne state so landing never locks out the next input.
    pub landing: Option<Travel>,
    clipped: bool,
    /// Foot elevation above deck zero, including the rise of the floor under the pilot.
    pub height: f64,
    pub low: bool,
    crouch: f64,
    velocity: f64,
    pub(crate) impact: f64,
    pub(crate) ledge: f64,
    armed: bool,
    origin: [f64; 3],
    target: [f64; 3],
    /// The ticks until the Boost pack is charged, and how many the last boost took.
    charge_wait: u32,
    charge_all: u32,
    /// How fast a climb and a landing go through their clips.
    pace: f64,
    jump: bool,
    duck: bool,
}

impl Default for Motion {
    fn default() -> Self {
        Self::IDLE
    }
}

impl Motion {
    pub const IDLE: Self = Self {
        kind: Travel::Ground,
        tick: 0,
        landing: None,
        clipped: false,
        height: 0.0,
        low: false,
        crouch: 0.0,
        velocity: 0.0,
        impact: 0.0,
        ledge: 0.0,
        armed: false,
        origin: [0.0; 3],
        target: [0.0; 3],
        charge_wait: 0,
        charge_all: BOOST_TICKS[0],
        pace: 1.0,
        jump: false,
        duck: false,
    };

    #[must_use]
    pub const fn climbing(self) -> bool {
        matches!(self.kind, Travel::Mantle | Travel::Climb)
    }

    /// A body that has just been set down, its feet at `height`.
    pub(crate) const fn standing(height: f64) -> Self {
        Self { height, ..Self::IDLE }
    }

    /// A body that only walks: its feet at `height`, stooping while `low`.
    pub(crate) fn walk(&mut self, height: f64, low: bool) {
        (self.height, self.low) = (height, low);
        self.crouch = mix(self.crouch, f64::from(u8::from(low)), 0.18);
    }
    /// How far down it has stooped, 0 to 1.
    pub(crate) const fn stoop(&self) -> f64 {
        self.crouch
    }
    /// The tick of its clip that `tick` ticks into a climb or a landing are; any other movement keeps the game's.
    fn frame(&self, tick: u32) -> u32 {
        if self.climbing() || self.landing.is_some() { (f64::from(tick) * self.pace + 1e-9) as u32 } else { tick }
    }

    /// `boost` is the rank the pack is called at.
    pub(crate) fn write(&self, boost: u32, out: &mut Writer<'_>) {
        out.open("motion", "{");
        out.text("kind", self.kind.name());
        out.whole("tick", self.frame(self.tick));
        if let Some(landing) = self.landing {
            out.text("landing", landing.name());
        }
        if self.clipped {
            out.flag("clipped", true);
        }
        out.number("height", self.height);
        out.number("velocity", self.velocity);
        out.number("crouch", self.crouch);
        out.number("ledge", self.ledge);
        out.number("impact", self.impact);
        out.number("charge", 1.0 - f64::from(self.charge_wait) / f64::from(self.charge_all));
        if self.charge_all != BOOST_TICKS[0] {
            out.whole("recharge", self.charge_all);
        }
        let takes = at(BOOST_STAMINA, boost);
        if takes < BOOST_STAMINA[0] {
            out.number("takes", takes);
        }
        out.flag("low", self.low);
        out.flag("armed", self.armed);
        out.unseen(|out| {
            out.flag("jump", self.jump);
            out.flag("duck", self.duck);
        });
        for (name, point) in [("from", self.origin), ("to", self.target)] {
            out.open(name, "[");
            for value in point {
                out.number("", value);
            }
            out.close("]");
        }
        out.close("}");
    }
}

/// Sample a contact track on Traversal's native frame grid. Breakpoints are strictly increasing.
fn track(points: &[(f64, f64)], at: f64) -> f64 {
    let mut a = points[0];
    for &b in &points[1..] {
        if at <= b.0 {
            return mix(a.1, b.1, clamp((at - a.0) / (b.0 - a.0), 0.0, 1.0));
        }
        a = b;
    }
    a.1
}

/// A slide's speed in metres a second, `tick` into it: a burst past a run that eases down to a jog without a jolt. It
/// carries about 7.5 m, at 6 m/s on average, under a run's 6.25 m/s, so a run of slides never outpaces a run.
fn slide(tick: f64) -> f64 {
    mix(9.0, 3.0, ease(tick / f64::from(SLIDE)))
}

/// How much of its way up and of its way over the lip a pull has made, `progress` of the way through it.
pub(crate) fn haul(high: bool, progress: f64) -> [f64; 2] {
    let rise = if high {
        track(
            &[
                (0., 0.),
                (5., 0.),
                (7., 8.4),
                (10., 14.7),
                (14., 10.),
                (19., 15.6),
                (24., 34.1),
                (30., 51.5),
                (35., 61.),
                (42., 72.),
            ],
            5. + 37. * progress,
        ) / 72.0
    } else {
        track(&[(9., 0.), (11., 5.6), (13., 9.5), (15., 12.6), (17., 20.), (20., 26.)], 9. + 11. * progress) / 26.0
    };
    // The hands pull up before they pull forward, keeping the camera clear of the face.
    let pull = if high { 0.31 } else { 0.1 };
    [rise, ease((progress - pull) / (1.0 - pull))]
}

/// Whether a lip this far over the feet is climbed to rather than swung over, and the seconds that takes. One higher
/// than a pilot's own grab takes as much longer as it is higher.
pub(crate) fn pull(rise: f64) -> (bool, f64) {
    let ticks = if rise > HIGH { f64::from(CLIMB) * max(1., rise / grip::RISE) } else { f64::from(MANTLE) };
    (rise > HIGH, ticks * DT)
}

impl Run {
    pub(crate) fn request_traversal(&mut self, command: Command) {
        if self.stage.aboard || matches!(self.action, Action::Throw | Action::Frag) {
            return;
        }
        let movement = &mut self.player.motion;
        if command == Command::Jump {
            movement.jump = true;
        } else {
            movement.duck = true;
        }
    }

    /// The protective footprint applies only to obstacles. The continuous deck below is
    /// sampled under the centre of the stance, so approaching a slope never counts as a lip.
    pub(crate) fn support(&self, x: f64, z: f64) -> f64 {
        self.support_from(x, z, self.player.motion.height)
    }

    /// What is under a body whose soles are at `feet`. Only a mission's own ground has solids to walk beneath.
    pub(crate) fn support_from(&self, x: f64, z: f64, feet: f64) -> f64 {
        if let Some(land) = &self.land {
            return max(land.top(x, z, RADIUS, feet + BODY), self.roof_at(x, z, RADIUS, feet));
        }
        let mut highest = self.wall_at(x, z, RADIUS);
        for (dx, dz) in STANCE {
            highest = max(highest, self.cover_at(x + dx, z + dz));
        }
        max(highest, self.hull_at(x, z, RADIUS, feet))
    }

    /// One boot can still rest on the lip while the centre of the stance is over open ground.
    pub(crate) fn supporting_panel(&self) -> Option<crate::destruction::Bounds> {
        let me = self.player;
        self.damage
            .rails()
            .filter(|panel| STANCE.iter().any(|&(dx, dz)| panel.contains(me.x + dx, me.z + dz)))
            .max_by(|a, b| a.high.total_cmp(&b.high))
    }

    /// Use the hull's actual elevation all the way across it, including over uneven ground.
    fn roof_at(&self, x: f64, z: f64, pad: f64, feet: f64) -> f64 {
        self.vehicles
            .iter()
            .filter(|car| !car.overhead([x, z], feet) && car.covers(x, z, pad))
            .map(|car| car.y + car.frame.size()[1])
            .fold(f64::NEG_INFINITY, max)
    }

    pub(crate) fn surface(&self, x: f64, z: f64, feet: f64) -> f64 {
        if let Some(land) = &self.land {
            return max(land.top(x, z, 0., feet + BODY), self.roof_at(x, z, 0., feet));
        }
        max(self.cover_at(x, z), self.wall_at(x, z, 0.))
    }

    fn lift(&mut self, destination: [f64; 3], price: f64) {
        // A grab takes precedence over a held trigger. An interrupted reload keeps the rounds
        // already committed by the normal reload clock, never awarding the next magazine early.
        self.cancel_burst();
        self.pose(Action::Idle);
        self.blade = crate::blade::Blade::default();
        let rise = destination[1] - self.feet();
        let braced = price < 12.;
        let pilot = &mut self.player;
        let movement = &mut pilot.motion;
        movement.velocity = 0.0;
        movement.landing = None;
        movement.clipped = false;
        movement.kind = if rise > HIGH { Travel::Climb } else { Travel::Mantle };
        movement.tick = 0;
        movement.low = false;
        movement.armed = self.gun.is_some();
        movement.pace = (if braced { 1.32 } else { 1. }) / self.soldier.mantle_time();
        movement.origin = [pilot.x, movement.height, pilot.z];
        movement.target = destination;
        pilot.stam -= price;
        pilot.vx = 0.0;
        pilot.vz = 0.0;
        self.sprint = false;
        self.aim = 0.0;
        self.sound("step");
    }

    /// The high grip has a small drop as the elbows take the load. The last transfer brings the
    /// leading knee over the lip. Weapon lower and raise use the existing mission's native clips.
    fn climb(&mut self) {
        let movement = self.player.motion;
        let [x, y, z] = movement.target;
        let [ox, oy, oz] = movement.origin;
        if !self.can_plant(movement.target) {
            self.player.motion.kind = Travel::Fall;
            self.player.motion.tick = 0;
            self.player.motion.velocity = 0.0;
            self.player.motion.armed = false;
            return;
        }
        // Play the original contact poses inside the grab. The weapon folds away and returns
        // during the move rather than adding time at either end. Begin moving on the first tick.
        let high = movement.kind == Travel::Climb;
        let ticks = if high { CLIMB } else { MANTLE };
        let plant = ticks - 6;
        let (before, elapsed) = (movement.frame(movement.tick), movement.frame(movement.tick + 1));
        let progress = clamp(f64::from(elapsed) / f64::from(plant), 0., 1.);
        let [rise, along] = haul(high, progress);
        let (tx, tz) = (mix(ox, x, along), mix(oz, z, along));
        if self.land.is_some() {
            // The whole pull has been swept. Testing each intermediate foot as a step would
            // pin the pilot to the bank until their leading boot cleared the lip.
            (self.player.x, self.player.z) = (tx, tz);
        } else {
            self.bound(tx, tz);
        }
        self.player.motion.height = mix(oy, y, rise);
        if before < plant && elapsed >= plant {
            self.sound("step");
        }
        if elapsed >= ticks {
            self.player.motion.kind = Travel::Ground;
            self.player.motion.tick = 0;
            self.player.motion.armed = false;
        }
    }

    fn takeoff(&mut self, boost: bool) {
        let rank = self.support.calls.rank(BOOST);
        let (charge, spends) = (at(BOOST_TICKS, rank), at(BOOST_STAMINA, rank));
        let me = &mut self.player;
        let movement = &mut me.motion;
        let from_slide = movement.kind == Travel::Slide;
        // A burn on the way down brakes the fall. A burn on the way up must not
        // turn the free rise of the preceding jump into an extra drop.
        movement.origin[1] =
            if movement.kind == Travel::Jump { min(movement.origin[1], movement.height) } else { movement.height };
        movement.tick = TAKEOFF;
        movement.kind = if boost { Travel::Boost } else { Travel::Jump };
        movement.landing = None;
        movement.clipped = false;
        movement.impact = 0.;
        movement.low = false;
        movement.velocity = 0.;
        if boost {
            (movement.charge_wait, movement.charge_all) = (charge, charge);
            movement.target = [libm::sin(me.yaw), 0., -libm::cos(me.yaw)];
        } else if from_slide {
            let speed = max(6.85, hypot(&[me.vx, me.vz]));
            me.vx = libm::sin(me.yaw) * speed;
            me.vz = -libm::cos(me.yaw) * speed;
        }
        self.player.stam -= if boost { spends } else { 10.0 };
        self.sound(if boost { "dash" } else { "step" });
    }

    fn leap(&mut self, pressing: Option<[f64; 2]>) {
        let movement = self.player.motion;
        if movement.kind == Travel::Boost || self.player.tired || self.player.stam < 5. {
            return;
        }
        if matches!(movement.kind, Travel::Jump | Travel::Fall) {
            let needs = at(BOOST_STAMINA, self.support.calls.rank(BOOST));
            if self.profile.boost_pack && movement.charge_wait == 0 && self.player.stam >= max(10., needs) {
                self.takeoff(true);
            }
            return;
        }
        if self.action != Action::Equip
            && let Some(destination) = self.grip(pressing)
            && let Some(price) = self.available_grab(destination)
        {
            self.lift(destination, price);
        } else if self.player.stam >= 10. {
            self.takeoff(false);
        }
    }

    fn duck(&mut self, running: bool) {
        let pilot = &mut self.player;
        let movement = &mut pilot.motion;
        if movement.kind == Travel::Slide {
            movement.low = !movement.low;
        } else if movement.kind == Travel::Ground {
            movement.landing = None;
            movement.tick = 0;
            movement.impact = 0.;
            if running && pilot.stam >= 14.0 && hypot(&[pilot.vx, pilot.vz]) >= 3.1 {
                movement.kind = Travel::Slide;
                movement.tick = 0;
                movement.low = true;
                movement.target = [libm::sin(pilot.yaw), 0.0, -libm::cos(pilot.yaw)];
                pilot.stam -= 14.0;
                self.sound("dash");
            } else {
                movement.low = !movement.low;
            }
        }
    }

    /// Called after the current tick's look is applied so a turn and a jump can grab the same lip.
    /// `run` is the sprint held and allowed, low or not.
    pub(crate) fn begin_traversal(&mut self, run: bool, pressing: Option<[f64; 2]>, strength: f64) {
        let yaw = self.player.yaw;
        let floor = self.floor_from(self.player.x, self.player.z, self.player.motion.height);
        let movement = &mut self.player.motion;
        let running = run && !movement.low;
        if movement.kind == Travel::Ground {
            // Honor ground contact before a first-tick jump, including a start on an incline.
            if !self.profile.drill {
                movement.height = max(movement.height, floor);
            }
        }
        let jump = core::mem::take(&mut movement.jump);
        let duck = core::mem::take(&mut movement.duck);
        let settle = if movement.kind == Travel::Ground { movement.pace } else { 1. };
        movement.impact = max(0.0, movement.impact - DT * 4.7 * settle);
        movement.charge_wait = movement.charge_wait.saturating_sub(1);
        if let Some(landing) = movement.landing {
            movement.tick += 1;
            let frames = if landing == Travel::Boost { 8 } else { 7 };
            if movement.frame(movement.tick) >= frames * 3 {
                movement.landing = None;
                movement.tick = 0;
            }
        } else if movement.kind != Travel::Ground {
            movement.tick += 1;
        }
        if movement.kind == Travel::Slide && movement.tick >= SLIDE {
            movement.tick = 0;
            movement.kind = Travel::Ground;
            // Still sprinting, the pilot rises into the run; else stays low.
            if run {
                movement.low = false;
            }
        } else if movement.kind == Travel::Slide {
            let heading = libm::atan2(movement.target[0], -movement.target[2]);
            let turn = SLIDE_TURN * DT;
            let heading = heading + clamp(angle(yaw - heading), -turn, turn);
            movement.target = [libm::sin(heading), 0.0, -libm::cos(heading)];
        }
        if !self.rescuing() && !matches!(self.action, Action::Throw | Action::Frag) {
            if jump {
                self.leap(pressing);
            } else if duck {
                self.duck(running);
            } else if let Some(direction) = pressing
                && strength > 0.3
                && matches!(self.player.motion.kind, Travel::Jump | Travel::Fall | Travel::Boost)
                && self.player.stam >= 5.
                && !self.player.tired
                && self.action != Action::Equip
                && let Some(destination) = self.air_grip(direction)
                && let Some(price) = self.available_grab(destination)
            {
                // A second tap gets the pack first. In flight only pressing into the face opts into a catch.
                self.lift(destination, price);
            }
        }
        let movement = &mut self.player.motion;
        if movement.kind == Travel::Slide {
            movement.crouch = track(
                &[
                    (0., 0.),
                    (1., 3.),
                    (3., 12.),
                    (6., 26.),
                    (8., 25.6),
                    (11., 26.),
                    (16., 25.7),
                    (19., 21.6),
                    (22., 16.4),
                    (25., 15.),
                ],
                f64::from(movement.tick) / 3.0,
            ) / 15.0;
        } else {
            let target = if movement.low { 1.0 } else { 0.0 };
            movement.crouch = mix(movement.crouch, target, if movement.kind == Travel::Ground { 0.18 } else { 0.32 });
            if (movement.crouch - target).abs() < 0.001 {
                movement.crouch = target;
            }
        }
    }

    pub(crate) fn ground_move(&mut self, x: f64, z: f64) {
        let pilot = self.player;
        let movement = pilot.motion;
        if movement.climbing() {
            self.climb();
            return;
        }
        let (x, z) = if movement.kind == Travel::Slide {
            let speed = slide(f64::from(movement.tick) + 0.5);
            self.player.vx = speed * movement.target[0];
            self.player.vz = speed * movement.target[2];
            (pilot.x + self.player.vx * DT, pilot.z + self.player.vz * DT)
        } else {
            (x, z)
        };
        // Resolve axes independently so glancing contact slides along the wall.
        // The mission step budget also covers the edge of a landing as the stance first touches it.
        let walking = matches!(movement.kind, Travel::Ground | Travel::Slide);
        let step = if self.land.is_some() && walking { STEP } else { 0.08 };
        let x = if self.support(x, pilot.z) <= movement.height + step { x } else { pilot.x };
        let z = if self.support(x, z) <= movement.height + step { z } else { pilot.z };
        self.bound(x, z);
        let (x, z) = (self.player.x, self.player.z);
        let mut floor =
            if self.profile.drill { 0. } else { max(self.support(x, z), self.floor_from(x, z, movement.height)) };
        let mut cap = self.flight_cap(z);
        if let Some(land) = &self.land {
            // Whoever a solid has caught inside it is never lifted onto its roof.
            if floor > movement.height + 0.5 {
                floor = land.floor_at(x, z, movement.height, RADIUS);
            }
            cap = land.ceiling(x, z, RADIUS, movement.height) - BODY;
        }
        let landing = self.soldier.landing_time();
        let movement = &mut self.player.motion;
        if walking && movement.height > floor + max(step, 0.16) {
            movement.kind = Travel::Fall;
            movement.landing = None;
            movement.tick = 0;
            movement.low = false;
        }
        if matches!(movement.kind, Travel::Jump | Travel::Boost | Travel::Fall) {
            movement.advance_flight(floor);
            // A low ceiling limits flight inside the wreck. Exterior jets use the whole arc.
            if movement.height > cap {
                movement.clipped = true;
                movement.height = cap;
                movement.velocity = min(movement.velocity, 0.0);
            }
            // A fast pack leap can meet rising plating even while the pilot is still ascending.
            if movement.height <= floor + 1e-8 && (movement.velocity < 0.0 || movement.height < floor) {
                let injury = movement.landing_damage(floor);
                movement.impact = clamp(-movement.velocity / JUMP_SPEED, 0., 1.);
                movement.landing = (movement.kind != Travel::Fall).then_some(movement.kind);
                movement.pace = 1. / landing;
                movement.clipped = false;
                movement.kind = Travel::Ground;
                movement.tick = 0;
                movement.velocity = 0.0;
                movement.height = floor;
                self.step_timer = 0.22;
                self.sound("step");
                if injury > 0. {
                    self.harm(crate::squad::Cause::Fall, x, z, injury);
                }
            }
        } else {
            movement.height = floor;
        }
    }

    pub(crate) fn finish_traversal(&mut self, pressing: Option<[f64; 2]>) {
        let me = self.player;
        if self.stage.aboard {
            return;
        }
        self.player.motion.ledge = if me.motion.kind == Travel::Ground
            && !self.rescuing()
            && !me.tired
            && me.stam >= 5.
            && matches!(self.action, Action::Idle | Action::Fire | Action::Reload)
        {
            self.grip(pressing).filter(|&to| self.available_grab(to).is_some()).map_or(0., |to| to[1] - self.feet())
        } else {
            0.0
        };
        self.player.y += self.feet() - 0.45 * me.motion.crouch;
    }
}
