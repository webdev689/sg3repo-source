//! First-person traversal. The 20 Hz poses of Traversal v5 run on the same 60 Hz clock in the room and
//! on the page. Contact, charge and the position of both feet are gameplay state. A view never moves a pilot.

use crate::events::Command;
use crate::json::Writer;
use crate::maths::{angle, clamp, ease, hypot, max, min, mix};
use crate::parts::Action;
use crate::run::Run;
use crate::tables::Step;
use crate::tick::DT;

/// The optional pack at the first hangar's service rack.
pub const PACK: [f64; 2] = [-6.0, 196.0];
const RADIUS: f64 = 0.23;
const COOLDOWN: u32 = 180;
/// Expressed in simulation ticks. Keep the draw and horizon envelopes in arms/traversal.ts aligned.
const MANTLE: u32 = 30;
const CLIMB: u32 = 50;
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
    /// Foot elevation above deck zero, including the rise of the floor under the pilot.
    pub height: f64,
    pub low: bool,
    crouch: f64,
    velocity: f64,
    impact: f64,
    pub(crate) ledge: f64,
    armed: bool,
    origin: [f64; 3],
    target: [f64; 3],
    charge_wait: u32,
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
        jump: false,
        duck: false,
    };

    #[must_use]
    pub const fn climbing(self) -> bool {
        matches!(self.kind, Travel::Mantle | Travel::Climb)
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("motion", "{");
        out.text("kind", self.kind.name());
        out.whole("tick", self.tick);
        out.number("height", self.height);
        out.number("velocity", self.velocity);
        out.number("crouch", self.crouch);
        out.number("ledge", self.ledge);
        out.number("impact", self.impact);
        out.number("charge", 1.0 - f64::from(self.charge_wait) / f64::from(COOLDOWN));
        out.flag("low", self.low);
        out.flag("armed", self.armed);
        out.flag("jump", self.jump);
        out.flag("duck", self.duck);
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

impl Run {
    pub(crate) fn request_traversal(&mut self, command: Command) {
        if self.step == Step::Orbit || matches!(self.action, Action::Throw | Action::Frag) {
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
    fn support(&self, x: f64, z: f64) -> f64 {
        let mut highest = max(self.wall_at(x, z, RADIUS), self.cover_at(x, z));
        for (dx, dz) in [(RADIUS, 0.0), (-RADIUS, 0.0), (0.0, RADIUS), (0.0, -RADIUS)] {
            highest = max(highest, self.cover_at(x + dx, z + dz));
        }
        highest
    }

    fn surface(&self, x: f64, z: f64) -> f64 {
        max(self.cover_at(x, z), self.wall_at(x, z, 0.))
    }

    /// Find a usable lip in the facing direction. A thin fragment cannot carry the pilot. The
    /// destination is just inside the front face, never a leap through a whole wall to its far side.
    fn lip(&self, reach: f64) -> Option<[f64; 3]> {
        let me = &self.player;
        let (dx, dz) = (libm::sin(me.yaw), -libm::cos(me.yaw));
        for n in 1..=15 {
            let distance = f64::from(n) * (reach / 15.0);
            let x = me.x + dx * distance;
            let z = me.z + dz * distance;
            // Do not snap diagonally through a sealed corner to a lower ledge beyond.
            if self.wall_at(x, z, RADIUS) > 1.95 {
                return None;
            }
            let y = self.surface(x, z);
            if y <= me.motion.height + 0.09 {
                continue;
            }
            let (tx, tz) = (x + dx * 0.16, z + dz * 0.16);
            if y > 1.95 || self.surface(tx, tz) < y - 0.04 || self.support(tx, tz) > y + 0.04 {
                return None;
            }
            return Some([tx, y, tz]);
        }
        None
    }

    fn lift(&mut self, destination: [f64; 3]) {
        // A grab takes precedence over a held trigger. An interrupted reload keeps the rounds
        // already committed by the normal reload clock, never awarding the next magazine early.
        self.pose(Action::Idle);
        let pilot = &mut self.player;
        let movement = &mut pilot.motion;
        movement.velocity = 0.0;
        movement.kind = if destination[1] - movement.height > 1.35 { Travel::Climb } else { Travel::Mantle };
        movement.tick = 0;
        movement.low = false;
        movement.armed = self.gun.is_some();
        movement.origin = [pilot.x, movement.height, pilot.z];
        movement.target = destination;
        pilot.stam -= 12.0;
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
        if self.surface(x, z) + 0.05 < y {
            self.player.motion.kind = Travel::Fall;
            self.player.motion.tick = 0;
            self.player.motion.velocity = 0.0;
            return;
        }
        // Play the original contact poses inside the grab. The weapon folds away and returns
        // during the move rather than adding time at either end. Begin moving on the first tick.
        let high = movement.kind == Travel::Climb;
        let ticks = if high { CLIMB } else { MANTLE };
        let plant = ticks - 6;
        let elapsed = movement.tick + 1;
        let progress = clamp(f64::from(elapsed) / f64::from(plant), 0., 1.);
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
        let along = ease((progress - pull) / (1.0 - pull));
        self.bound(mix(ox, x, along), mix(oz, z, along));
        self.player.motion.height = mix(oy, y, rise);
        if elapsed == plant {
            self.sound("step");
        }
        if elapsed >= ticks {
            self.player.motion.kind = Travel::Ground;
            self.player.motion.tick = 0;
            self.player.motion.armed = false;
        }
    }

    fn takeoff(&mut self, boost: bool) {
        let me = &mut self.player;
        let movement = &mut me.motion;
        let from_slide = movement.kind == Travel::Slide;
        movement.kind = if boost { Travel::Boost } else { Travel::Jump };
        movement.tick = 0;
        movement.low = false;
        // v5's 12-frame launch-to-contact span, at one metre of rise. A second tap ignites the pack.
        movement.velocity = if boost { 7.1 } else { 7.0 };
        if boost {
            movement.charge_wait = COOLDOWN;
        }
        if boost || from_slide {
            // A jump out of a slide keeps the slide's speed where it is the faster.
            let speed = if boost { 16.5 } else { max(6.85, hypot(&[me.vx, me.vz])) };
            me.vx = libm::sin(me.yaw) * speed;
            me.vz = -libm::cos(me.yaw) * speed;
        }
        me.stam -= if boost { 14.0 } else { 10.0 };
        self.sound(if boost { "dash" } else { "step" });
    }

    fn leap(&mut self) {
        let movement = self.player.motion;
        if movement.kind == Travel::Boost || self.player.tired || self.player.stam < 10.0 {
            return;
        }
        if matches!(movement.kind, Travel::Jump | Travel::Fall) {
            if self.profile.boost_pack && movement.charge_wait == 0 && self.player.stam >= 14.0 {
                self.takeoff(true);
            }
            return;
        }
        if let Some(destination) = self.lip(1.55)
            && self.player.stam >= 12.0
            && self.action != Action::Equip
        {
            self.lift(destination);
        } else {
            self.takeoff(false);
        }
    }

    fn duck(&mut self, running: bool) {
        let pilot = &mut self.player;
        let movement = &mut pilot.motion;
        if movement.kind == Travel::Slide {
            movement.low = !movement.low;
        } else if movement.kind == Travel::Ground {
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
    pub(crate) fn begin_traversal(&mut self, run: bool, forward: bool) {
        let yaw = self.player.yaw;
        let movement = &mut self.player.motion;
        let running = run && !movement.low;
        if movement.kind == Travel::Ground {
            // Honor ground contact before a first-tick jump, including a start on an incline.
            if !self.profile.drill {
                movement.height = max(movement.height, crate::maze::deck(self.player.x, self.player.z));
            }
        }
        let jump = core::mem::take(&mut movement.jump);
        let duck = core::mem::take(&mut movement.duck);
        movement.impact = max(0.0, movement.impact - DT * 4.7);
        movement.charge_wait = movement.charge_wait.saturating_sub(1);
        if movement.kind != Travel::Ground {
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
        if !matches!(self.action, Action::Throw | Action::Frag) {
            if jump {
                self.leap();
            } else if duck {
                self.duck(running);
            } else if forward
                && self.player.motion.kind == Travel::Jump
                && self.player.stam >= 12.0
                && !self.player.tired
                && self.action != Action::Equip
                && let Some(destination) = self.lip(0.79)
            {
                // An early jump into the face still grabs. Letting go of forward opts out.
                self.lift(destination);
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
        let x = if self.support(x, pilot.z) <= movement.height + 0.08 { x } else { pilot.x };
        let z = if self.support(x, z) <= movement.height + 0.08 { z } else { pilot.z };
        self.bound(x, z);
        let (x, z) = (self.player.x, self.player.z);
        let floor = if self.profile.drill { 0. } else { max(self.support(x, z), crate::maze::deck(x, z)) };
        let cap =
            if self.profile.drill { 2.03 } else { crate::passages::section(z).map_or(2.03, |(_, _, h)| h + 1.54) };
        let movement = &mut self.player.motion;
        if matches!(movement.kind, Travel::Ground | Travel::Slide) && movement.height > floor + 0.16 {
            movement.kind = Travel::Fall;
            movement.tick = 0;
            movement.low = false;
        }
        if matches!(movement.kind, Travel::Jump | Travel::Boost | Travel::Fall) {
            let gravity = if movement.kind == Travel::Boost { 17.0 } else { 23.333333333333332 };
            movement.height += (movement.velocity - gravity * DT * 0.5) * DT;
            movement.velocity -= gravity * DT;
            // A low ceiling limits flight inside the wreck. Exterior jets use the whole arc.
            if !self.step.outside() && movement.height > cap {
                movement.height = cap;
                movement.velocity = min(movement.velocity, 0.0);
            }
            // A fast pack leap can meet rising plating even while the pilot is still ascending.
            if movement.height <= floor + 1e-8 && (movement.velocity < 0.0 || movement.height < floor) {
                movement.impact = clamp(-movement.velocity / 7.0, 0., 1.);
                movement.kind = Travel::Ground;
                movement.tick = 0;
                movement.velocity = 0.0;
                movement.height = floor;
                self.step_timer = 0.22;
                self.sound("step");
            }
        } else {
            movement.height = floor;
        }
    }

    pub(crate) fn finish_traversal(&mut self) {
        let me = self.player;
        if self.step == Step::Orbit {
            return;
        }
        if !self.profile.boost_pack
            && self.step == Step::Breach
            && me.motion.height < 0.6
            && self.near(PACK[0], PACK[1]) < 1.27
        {
            self.profile.boost_pack = true;
            self.sound("equip");
            self.com("Boost pack online. Jump again in midair to ignite.".into(), 4.0, "Suit");
            self.save();
        }
        self.player.motion.ledge = if me.motion.kind == Travel::Ground
            && !me.tired
            && me.stam >= 12.0
            && matches!(self.action, Action::Idle | Action::Fire | Action::Reload)
        {
            self.lip(1.55).map_or(0.0, |target| target[1] - me.motion.height)
        } else {
            0.0
        };
        let floor =
            if self.outside() { -self.crater_depth(me.x, me.z) * (1.0 - ease(me.motion.height / 0.75)) } else { 0.0 };
        self.player.y += floor + me.motion.height - 0.45 * me.motion.crouch;
    }
}
