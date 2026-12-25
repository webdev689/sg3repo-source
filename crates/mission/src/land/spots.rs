//! Ground for someone to come up on or stand at, found by a few throws of the mission's own dice.

use super::Land;
use crate::maths::{Random, hypot};
use crate::run::Run;
use core::f64::consts::TAU;

impl Land {
    /// Ground between `near` and `far` metres of a place that a creature can stand on, and get to.
    pub(crate) fn beside(&self, random: &mut Random, [x, z]: [f64; 2], near: f64, far: f64) -> Option<[f64; 2]> {
        (0..40).find_map(|_| {
            let (turn, out) = (random.draw() * TAU, near + (far - near) * random.draw());
            let at = [x + out * libm::sin(turn), z + out * libm::cos(turn)];
            (self.free(at[0], at[1], 0.4) && self.reaches(at[0], at[1])).then_some(at)
        })
    }
}

impl Run {
    /// Ground between `near` and `far` metres from a soldier for others to come up on, out of sight if there is any: a
    /// dozen looks for that, then the furthest there was. `toward` keeps them to one side.
    pub(crate) fn cover(
        &self,
        random: &mut Random,
        me: [f64; 3],
        [near, far]: [f64; 2],
        toward: Option<[f64; 2]>,
    ) -> Option<[f64; 2]> {
        let land = self.land.as_ref()?;
        let ahead = toward.map(|[x, z]| libm::atan2(x - me[0], z - me[2]));
        let (mut best, mut most, mut looks) = (None, 0., 0);
        for _ in 0..90 {
            let turn = (random.draw() - 0.5) * TAU;
            // Half a turn either way, or a quarter of one about the side they come from.
            let bearing = ahead.map_or(turn, |ahead| ahead + turn * 0.25);
            let out = near + (far - near) * random.draw();
            let (x, z) = (me[0] + out * libm::sin(bearing), me[2] + out * libm::cos(bearing));
            let free = land.free(x, z, 0.6) && land.reaches(x, z);
            if !free || !self.vacant(near * 0.6, |by, on| hypot(&[by - x, on - z])) {
                continue;
            }
            if !land.sees(&self.damage, me, [x, land.height(x, z) + 1.6, z]) {
                return Some([x, z]);
            }
            if out > most {
                (best, most) = (Some([x, z]), out);
            }
            looks += 1;
            if looks > 12 {
                break;
            }
        }
        best
    }
}
