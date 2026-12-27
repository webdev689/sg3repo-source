//! Traversal v5's travel.cjs body.boost. Each key gives a frame, forward travel and rise in rig pixels.
//! The mission keeps its long field leap (11 m to contact) and 1.05 m hop, with v5's 40:24 height ratio.
use crate::maths::{ease, mix};
use crate::tick::DT;

/// The tick a jump and a boost start at: v5's frame that leaves the ground. The crouch before it is never played, so
/// the feet leave as the press is heard.
pub(super) const TAKEOFF: u32 = 5 * 3;
pub const BOOST_CONTACT: u32 = 26 * 3;
pub const GRAVITY: f64 = 70. / 3.;
pub(super) const JUMP_SPEED: f64 = 7.;
const KEYS: [[f64; 3]; 12] = [
    [4., 0., 0.],
    [5., 0., 0.],
    [7., 5., 11.8],
    [10., 19., 30.],
    [13., 36.8, 38.5],
    [15., 49.3, 40.],
    [19., 74., 35.4],
    [22., 91., 25.7],
    [24., 101., 15.3],
    [26., 110., 0.],
    [28., 117., 0.],
    [30., 119.6, 0.],
];

// The prototype's shape-preserving Hermite tangents stop at each change of direction.
// Include the planted keys on both sides so neither contact is extrapolated.
fn sample(tick: u32, axis: usize) -> f64 {
    let frame = f64::from(tick.min(BOOST_CONTACT)) / 3.;
    if tick <= TAKEOFF {
        return 0.;
    }
    let i = KEYS.partition_point(|point| point[0] < frame) - 1;
    let slope = |j: usize| (KEYS[j + 1][axis] - KEYS[j][axis]) / (KEYS[j + 1][0] - KEYS[j][0]);
    let tangent = |a: f64, b: f64| if a * b <= 0. { 0. } else { 2. * a * b / (a + b) };
    let (a, b) = (KEYS[i], KEYS[i + 1]);
    let span = b[0] - a[0];
    let progress = (frame - a[0]) / span;
    let remaining = 1. - progress;
    let start = tangent(slope(i - 1), slope(i));
    let end = tangent(slope(i), slope(i + 1));
    mix(a[axis], b[axis], ease(progress)) + span * remaining * progress * (remaining * start - progress * end)
}

/// The HUD projects from these same samples when checking a bite or low wave.
#[must_use]
pub fn boost_rise(tick: u32) -> f64 {
    sample(tick, 2) * (1.05 / 24.)
}

pub(super) fn speed(tick: u32) -> f64 {
    let t = tick.min(BOOST_CONTACT);
    (sample(t, 1) - sample(t.saturating_sub(1), 1)) * 0.1 / DT
}

impl super::Motion {
    // Isolate the pack's thrust from steering. The stick can still trim the trajectory, but neutral
    // input no longer applies air drag to the authored acceleration and braking a second time.
    pub(crate) fn boost_velocity(&self, vx: f64, vz: f64, accel: f64) -> (f64, f64) {
        if self.kind != super::Travel::Boost {
            return (vx, vz);
        }
        if self.tick == TAKEOFF {
            return (0., 0.);
        }
        let thrust = speed(self.tick) - speed(self.tick - 1) * (1. - accel);
        (vx + thrust * self.target[0], vz + thrust * self.target[2])
    }

    /// Whether the feet are on the ground.
    pub(crate) fn grounded(&self) -> bool {
        self.kind == super::Travel::Ground
    }

    /// Thrown off the ground by a blast.
    pub(crate) fn thrown(&mut self, up: f64) {
        if self.climbing() {
            return;
        }
        self.kind = super::Travel::Fall;
        self.landing = None;
        self.tick = 0;
        self.low = false;
        self.velocity = crate::maths::max(self.velocity, up);
        self.height += 0.08;
    }

    /// A jump or pack burn pays only the net drop, even under a low beam. For a free
    /// fall or blast, recover the apex and exclude the fraction of a tick below the floor.
    pub(super) fn landing_damage(&self, floor: f64) -> f64 {
        const SAFE: f64 = 3.;
        const PER_METRE: f64 = 12.;
        if self.velocity >= 0. {
            return 0.;
        }
        let start = if self.kind == super::Travel::Fall {
            self.height + self.velocity * self.velocity / (2. * GRAVITY)
        } else {
            self.origin[1]
        };
        libm::round(crate::maths::max(0., start - floor - SAFE) * PER_METRE)
    }

    pub(super) fn advance_flight(&mut self, floor: f64) {
        use super::Travel;
        if self.kind != Travel::Fall {
            if self.tick == TAKEOFF {
                // Start from an uphill stance without losing midair height.
                self.height = crate::maths::max(self.height, floor);
                self.velocity = if self.kind == Travel::Jump { JUMP_SPEED } else { 0. };
                return;
            }
            if self.kind == Travel::Boost && !self.clipped && self.tick <= BOOST_CONTACT {
                let delta = boost_rise(self.tick) - boost_rise(self.tick - 1);
                self.height += delta;
                self.velocity = delta / DT;
                return;
            }
        }
        // A normal hop is v5's parabola. Continue falling after a ceiling hit or over lower ground.
        self.height += (self.velocity - GRAVITY * DT * 0.5) * DT;
        self.velocity -= GRAVITY * DT;
    }
}
