//! The craft, what a player asks of it each tick, and how it flies: an arcade craft, not a simulation. It turns at
//! rates that ease toward the stick, thrusts along its own axes, and a flight assist damps the drift on each axis the
//! player lets go of, so it goes where it points. Its speed has a soft cap: thrust never pushes past it, and speed
//! over it, after a boost or as the gear comes down, bleeds away over a second or so.

use crate::frame::{LEVEL, Turn, Vector, add, length, rotated, scaled, spun, toward, unrotated};
use crate::weapons::{RACK, RELOAD_TICKS};
use rules::TICK_SECONDS;

/// The fastest each turn goes at full stick, radians a second: nose right, nose up, right wing down.
pub const YAW_RATE: f64 = 1.9;
pub const PITCH_RATE: f64 = 1.7;
pub const ROLL_RATE: f64 = 2.6;
/// How fast a turn's rate eases toward the stick's, radians a second each second.
pub const ANGULAR_ACCEL: f64 = 9.0;
/// The share of each turn's rate left with the gear more than half down.
pub const GEAR_TURN: f64 = 0.6;
/// The main engines' push along the nose, low and boosted, metres a second each second, at full forward.
pub const LOW: f64 = 24.0;
pub const HIGH: f64 = 46.0;
/// The retro's push back, and the jets' push sideways and up or down, at full stick.
pub const RETRO: f64 = 18.0;
pub const STRAFE: f64 = 18.0;
pub const LIFT: f64 = 18.0;
/// An axis held less than this either way counts as let go: no push, and the assist damps that axis.
pub const DEADZONE: f64 = 0.05;
/// How fast the assist damps the drift sideways and up or down, and the drift along the nose, a share each second.
pub const ASSIST: f64 = 2.6;
pub const DRAG: f64 = 0.5;
/// The speed caps, metres a second: cruising, boosting with the engines on, and with the gear more than half down.
pub const CRUISE: f64 = 45.0;
pub const BOOST: f64 = 80.0;
pub const GEAR_CAP: f64 = 15.0;
/// How fast speed over the cap bleeds away, a share of the excess each second.
pub const BLEED: f64 = 1.8;
/// The seconds the gear takes to go all the way down or up.
pub const GEAR_SECONDS: f64 = 1.4;
/// A turn whose rate changes by more than this in a tick, radians a second, fires its jets.
pub const JET_THRESHOLD: f64 = 1e-3;

/// Each jet's bit: a nozzle that fires one way and so pushes the craft the other.
pub const JET_NOSE_LEFT: u32 = 0;
pub const JET_NOSE_RIGHT: u32 = 1;
pub const JET_NOSE_UP: u32 = 2;
pub const JET_NOSE_DOWN: u32 = 3;
pub const JET_NOSE_FRONT_LEFT: u32 = 4;
pub const JET_NOSE_FRONT_RIGHT: u32 = 5;
pub const JET_TAIL_LEFT: u32 = 6;
pub const JET_TAIL_RIGHT: u32 = 7;
pub const JET_TAIL_LEFT_UP: u32 = 8;
pub const JET_TAIL_LEFT_DOWN: u32 = 9;
pub const JET_TAIL_RIGHT_UP: u32 = 10;
pub const JET_TAIL_RIGHT_DOWN: u32 = 11;
/// Every jet by name, in the order of its bit.
pub const JETS: [&str; 12] = [
    "nose_left",
    "nose_right",
    "nose_up",
    "nose_down",
    "nose_front_left",
    "nose_front_right",
    "tail_left",
    "tail_right",
    "tail_left_up",
    "tail_left_down",
    "tail_right_up",
    "tail_right_down",
];

/// The jets one push or turn fires, as bits.
const fn bits(jets: &[u32]) -> u32 {
    let mut bits = 0;
    let mut at = 0;
    while at < jets.len() {
        bits |= 1 << jets[at];
        at += 1;
    }
    bits
}

/// The jets of each push and turn, the positive way first: right, up, back; nose right, nose up, right wing down.
pub const STRAFE_JETS: [u32; 2] = [bits(&[JET_NOSE_LEFT, JET_TAIL_LEFT]), bits(&[JET_NOSE_RIGHT, JET_TAIL_RIGHT])];
pub const LIFT_JETS: [u32; 2] = [
    bits(&[JET_NOSE_DOWN, JET_TAIL_LEFT_DOWN, JET_TAIL_RIGHT_DOWN]),
    bits(&[JET_NOSE_UP, JET_TAIL_LEFT_UP, JET_TAIL_RIGHT_UP]),
];
pub const RETRO_JETS: u32 = bits(&[JET_NOSE_FRONT_LEFT, JET_NOSE_FRONT_RIGHT]);
pub const YAW_JETS: [u32; 2] = [bits(&[JET_NOSE_LEFT, JET_TAIL_RIGHT]), bits(&[JET_NOSE_RIGHT, JET_TAIL_LEFT])];
pub const PITCH_JETS: [u32; 2] = [
    bits(&[JET_NOSE_DOWN, JET_TAIL_LEFT_UP, JET_TAIL_RIGHT_UP]),
    bits(&[JET_NOSE_UP, JET_TAIL_LEFT_DOWN, JET_TAIL_RIGHT_DOWN]),
];
pub const ROLL_JETS: [u32; 2] =
    [bits(&[JET_TAIL_LEFT_DOWN, JET_TAIL_RIGHT_UP]), bits(&[JET_TAIL_LEFT_UP, JET_TAIL_RIGHT_DOWN])];

/// Which gun fires next.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Gun {
    #[default]
    Left = 0,
    Right = 1,
}

impl Gun {
    pub const ALL: [Gun; 2] = [Gun::Left, Gun::Right];

    #[must_use]
    pub const fn other(self) -> Gun {
        match self {
            Gun::Left => Gun::Right,
            Gun::Right => Gun::Left,
        }
    }
}

/// How the main engines burn, for the flames drawn: off, low, or boosted.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Thrust {
    #[default]
    None = 0,
    Low = 1,
    High = 2,
}

impl Thrust {
    pub const ALL: [Thrust; 3] = [Thrust::None, Thrust::Low, Thrust::High];
    pub const NAMES: [&str; 3] = ["none", "low", "high"];
}

/// What the player holds for a tick. Each axis is -1 to 1: forward (main engines, or the retro back), strafe right,
/// lift up, yaw the nose right, pitch the nose up, roll the right wing down. Then the boost, the gear wanted down (the
/// page keeps the toggle), and each weapon's trigger.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Controls {
    pub forward: f64,
    pub strafe: f64,
    pub lift: f64,
    pub yaw: f64,
    pub pitch: f64,
    pub roll: f64,
    pub boost: bool,
    pub gear: bool,
    pub blaster: bool,
    pub missile: bool,
    pub phaser: bool,
}

/// An axis held to its range: past it counts as its end, and no number as none.
fn held(axis: f64) -> f64 {
    if axis.is_finite() { axis.clamp(-1.0, 1.0) } else { 0.0 }
}

impl Controls {
    /// The controls with every axis held to its range, so a world never takes a NaN or an infinity from them.
    #[must_use]
    pub fn held(&self) -> Controls {
        let (forward, strafe, lift) = (held(self.forward), held(self.strafe), held(self.lift));
        let (yaw, pitch, roll) = (held(self.yaw), held(self.pitch), held(self.roll));
        Controls { forward, strafe, lift, yaw, pitch, roll, ..*self }
    }
}

/// A craft. Its place and velocity in the world; its turn, body to world; its rates about its body's axes, radians
/// a second: pitch about +X, roll about +Y and yaw about -Z, so each is positive the way its stick's positive turns
/// it (nose up, right wing down, nose right). Its gear's and its missile doors' shares down and open, its phaser's
/// heat and whether it is locked by it; the ticks until a gun fires and which fires next; the ticks until a missile
/// launches, the doors may shut, the next missile is reloaded and a burn shows; and the missiles in its rack. Then
/// what it shows, written and never read back: its engines' thrust, its jets as bits and its beam's length.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Craft {
    pub place: Vector,
    pub velocity: Vector,
    pub turn: Turn,
    pub rates: Vector,
    pub gear: f64,
    pub doors: f64,
    pub heat: f64,
    pub locked: bool,
    pub gun_wait: u32,
    pub next_gun: Gun,
    pub missile_wait: u32,
    pub open_wait: u32,
    pub reload: u32,
    pub burn_wait: u32,
    pub rack: u32,
    pub thrust: Thrust,
    pub jets: u32,
    pub beam: f64,
}

/// A craft at rest at (x, y, z), level with its nose north, its gear down and its rack full.
#[must_use]
pub const fn parked(x: f64, y: f64, z: f64) -> Craft {
    Craft {
        place: [x, y, z],
        velocity: [0.0; 3],
        turn: LEVEL,
        rates: [0.0; 3],
        gear: 1.0,
        doors: 0.0,
        heat: 0.0,
        locked: false,
        gun_wait: 0,
        next_gun: Gun::Left,
        missile_wait: 0,
        open_wait: 0,
        reload: RELOAD_TICKS,
        burn_wait: 0,
        rack: RACK,
        thrust: Thrust::None,
        jets: 0,
        beam: 0.0,
    }
}

impl Craft {
    /// Its speed through the world.
    #[must_use]
    pub fn speed(&self) -> f64 {
        length(self.velocity)
    }

    /// A place on the craft, in its body's axes, in the world.
    #[must_use]
    pub fn point(&self, body: Vector) -> Vector {
        add(self.place, rotated(self.turn, body))
    }

    /// Whether its gear is more than half down, which slows its turns and caps its speed low.
    #[must_use]
    pub fn geared(&self) -> bool {
        self.gear > 0.5
    }
}

/// The jets of a push or turn that went `by`, more than `past` either way.
fn fired(by: f64, past: f64, jets: [u32; 2]) -> u32 {
    if by > past {
        jets[0]
    } else if by < -past {
        jets[1]
    } else {
        0
    }
}

/// Whether an axis is held past the deadzone.
fn pressed(axis: f64) -> bool {
    axis.abs() > DEADZONE
}

/// `velocity`'s part along an axis after a tick: pushed by `push` while the axis is held, else damped at `rate`.
fn assisted(velocity: f64, axis: f64, push: f64, rate: f64) -> f64 {
    if pressed(axis) { velocity + axis * push * TICK_SECONDS } else { velocity * libm::exp(-rate * TICK_SECONDS) }
}

/// The craft one tick on under `controls`, already held to their range: the gear moves, the rates ease toward the
/// stick and turn the craft, the engines and jets push along its new axes while the assist damps the axes let go,
/// the speed is held to its cap, and the craft moves. The gear slows it as it stood when the tick began.
#[must_use]
pub(crate) fn fly(craft: &Craft, controls: &Controls) -> Craft {
    let gear = toward(craft.gear, if controls.gear { 1.0 } else { 0.0 }, TICK_SECONDS / GEAR_SECONDS);
    let geared = craft.geared();
    let slowed = if geared { GEAR_TURN } else { 1.0 };
    let sticks = [controls.pitch * PITCH_RATE, controls.roll * ROLL_RATE, controls.yaw * YAW_RATE];
    let most = ANGULAR_ACCEL * TICK_SECONDS;
    let rates = core::array::from_fn(|axis| toward(craft.rates[axis], sticks[axis] * slowed, most));
    let [pitch, roll, yaw] = rates;
    let turn = spun(craft.turn, [pitch, roll, -yaw], TICK_SECONDS);
    let mut jets = fired(pitch - craft.rates[0], JET_THRESHOLD, PITCH_JETS)
        | fired(roll - craft.rates[1], JET_THRESHOLD, ROLL_JETS)
        | fired(yaw - craft.rates[2], JET_THRESHOLD, YAW_JETS);
    jets |= fired(controls.strafe, DEADZONE, STRAFE_JETS) | fired(controls.lift, DEADZONE, LIFT_JETS);
    let engines = controls.forward > DEADZONE;
    let thrust = match (engines, controls.boost) {
        (false, _) => Thrust::None,
        (true, false) => Thrust::Low,
        (true, true) => Thrust::High,
    };
    if controls.forward < -DEADZONE {
        jets |= RETRO_JETS;
    }
    let along = match thrust {
        Thrust::None => RETRO,
        Thrust::Low => LOW,
        Thrust::High => HIGH,
    };
    let [right, ahead, up] = unrotated(turn, craft.velocity);
    let body = [
        assisted(right, controls.strafe, STRAFE, ASSIST),
        assisted(ahead, controls.forward, along, DRAG),
        assisted(up, controls.lift, LIFT, ASSIST),
    ];
    let velocity = rotated(turn, body);
    let cap = if geared {
        GEAR_CAP
    } else if engines && controls.boost {
        BOOST
    } else {
        CRUISE
    };
    let velocity = capped(velocity, craft.speed(), cap);
    let place = add(craft.place, scaled(velocity, TICK_SECONDS));
    Craft { place, velocity, turn, rates, gear, thrust, jets, ..*craft }
}

/// `velocity` held to the cap, softly: thrust never pushes past it, and a craft that started the tick over it keeps
/// only its excess bled for a tick.
fn capped(velocity: Vector, before: f64, cap: f64) -> Vector {
    let limit = if before > cap { cap + (before - cap) * libm::exp(-BLEED * TICK_SECONDS) } else { cap };
    let speed = length(velocity);
    if speed > limit { scaled(velocity, limit / speed) } else { velocity }
}
