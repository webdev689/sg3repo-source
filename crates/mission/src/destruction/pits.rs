//! The craters dug in the ground, and which of them reach a point. A long battle digs a hundred, and its rules ask how
//! deep the ground is hundreds of times a tick, for every look, step and wheel.
use crate::maths::{clamp, hypot, max, min};
use alloc::vec::Vec;

/// The most small craters, a grenade's or a round's, that the ground keeps.
pub(super) const HOLD: usize = 24;
/// The most it keeps in all once a mission's strikes dig it too.
pub(super) const DUG: usize = 96;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Pit {
    pub(crate) x: f64,
    pub(crate) z: f64,
    pub(crate) radius: f64,
    pub(crate) depth: f64,
    /// How high the soil a big blast threw out stands round it.
    pub(crate) lip: f64,
    /// The other end of a furrow.
    pub(crate) to: Option<[f64; 2]>,
}
impl Pit {
    /// A crater of the old, small kind, all within its radius.
    pub(super) const fn small(x: f64, z: f64, radius: f64, depth: f64) -> Self {
        Self { x, z, radius, depth, lip: 0., to: None }
    }
    /// How far a point is from it.
    fn off(&self, x: f64, z: f64) -> f64 {
        let (mut cx, mut cz) = (self.x, self.z);
        if let Some([tx, tz]) = self.to {
            let (dx, dz) = (tx - cx, tz - cz);
            let part = crate::maths::unit(((x - cx) * dx + (z - cz) * dz) / max(1e-9, dx * dx + dz * dz));
            (cx, cz) = (cx + dx * part, cz + dz * part);
        }
        hypot(&[x - cx, z - cz])
    }
    /// How far it lowers the ground at a point, and how far its lip raises it.
    fn cut(&self, x: f64, z: f64) -> [f64; 2] {
        let out = self.off(x, z) / self.radius;
        let rim = (out - 0.86) / 0.44;
        let lip = if (0. ..1.).contains(&rim) { rim * (1. - rim) * 4. } else { 0. };
        [self.depth * max(0., 1. - out * out), self.lip * lip * lip]
    }
    /// How far from its middle it changes the ground.
    pub(crate) fn reach(&self) -> f64 {
        let half = self.to.map_or(0., |[x, z]| hypot(&[x - self.x, z - self.z]));
        self.radius * if self.lip > 0. { 1.3 } else { 1. } + half
    }
}

/// How wide the squares are that the ground is told apart by, metres.
const SQUARE: f64 = 16.;
/// How many of them lie side by side before their numbers come round again. A crater a whole round away is asked about
/// too, and reaches nothing.
const ROUND: usize = 16;
/// The square a coordinate falls in, counted from further out than any ground goes.
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "a place on the ground, from its far edge")]
fn square(at: f64) -> usize {
    ((at + 65_536.) / SQUARE) as u32 as usize
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Pits {
    /// No more than `DUG`.
    all: Vec<Pit>,
    /// For each square of a round, a bit for each of `all` that may reach into it. None before the first is dug.
    near: Vec<u128>,
}
impl From<Vec<Pit>> for Pits {
    fn from(all: Vec<Pit>) -> Self {
        let mut pits = Self { all, near: Vec::new() };
        pits.index();
        pits
    }
}
impl Pits {
    pub(super) const fn none() -> Self {
        Self { all: Vec::new(), near: Vec::new() }
    }
    pub(super) fn all(&self) -> &[Pit] {
        &self.all
    }
    /// Notes which squares each crater reaches into, after any of them changed.
    fn index(&mut self) {
        self.near.clear();
        self.near.resize(ROUND * ROUND, 0);
        for (at, pit) in self.all.iter().enumerate() {
            let [tx, tz] = pit.to.unwrap_or([pit.x, pit.z]);
            // A hand wider than it is, so no rounding of a point at its edge puts it in a square without the crater.
            let reach = pit.radius * if pit.lip > 0. { 1.3 } else { 1. } + 0.1;
            let across = |a: f64, b: f64| {
                let (from, to) = (square(min(a, b) - reach), square(max(a, b) + reach));
                from..=to.min(from + ROUND - 1)
            };
            for row in across(pit.z, tz) {
                for column in across(pit.x, tx) {
                    self.near[row % ROUND * ROUND + column % ROUND] |= 1 << at;
                }
            }
        }
    }
    /// How far the ground is dug out at a point, or how far a lip stands over it, as less than nothing.
    pub(super) fn dug(&self, x: f64, z: f64) -> f64 {
        let (mut depth, mut lip) = (0., 0.);
        let mut near = self.near.get(square(z) % ROUND * ROUND + square(x) % ROUND).copied().unwrap_or(0);
        while near != 0 {
            let pit = &self.all[near.trailing_zeros() as usize];
            near &= near - 1;
            if pit.lip > 0. {
                if pit.off(x, z) < pit.radius * 1.3 {
                    let [cut, rim] = pit.cut(x, z);
                    (depth, lip) = (max(depth, cut), max(lip, rim));
                }
                continue;
            }
            let dx = x - pit.x;
            let dz = z - pit.z;
            let slope = max(0., 1. - (dx * dx + dz * dz) / (pit.radius * pit.radius));
            depth = max(depth, pit.depth * slope * slope);
        }
        // A lip gives way where another crater cuts into it.
        if lip > 0. { depth - lip * max(0., 1. - depth / 0.3) } else { depth }
    }
    /// A hole from the sky, or a furrow. One dug again in its own place only deepens. Once there are as many as the
    /// ground keeps, the smallest fills in, and of those the oldest.
    pub(super) fn dig_pit(&mut self, pit: Pit) {
        let same = |cut: &Pit| cut.to == pit.to && hypot(&[cut.x - pit.x, cut.z - pit.z]) < 0.35 && cut.lip > 0.;
        if let Some(cut) = self.all.iter_mut().find(|cut| same(cut)) {
            cut.depth = max(cut.depth, pit.depth);
            cut.radius = max(cut.radius, pit.radius);
        } else {
            if self.all.len() >= DUG {
                let least = (0..DUG).min_by(|&a, &b| self.all[a].radius.total_cmp(&self.all[b].radius));
                self.all.remove(least.unwrap_or(0));
            }
            self.all.push(pit);
        }
        self.index();
    }
    /// A small one, as `dig` does.
    pub(super) fn dig(&mut self, x: f64, z: f64, y: f64, scale: f64) {
        dig(&mut self.all, x, z, y, scale);
        self.index();
    }
}

/// A small crater, a grenade's or a round's that burst `y` over the ground.
pub(super) fn dig(cuts: &mut Vec<Pit>, x: f64, z: f64, y: f64, scale: f64) {
    let strength = clamp(1. - max(0., y) * 0.45, 0.25, 1.);
    let pit = Pit::small(x, z, (1.55 + 1.05 * strength) * scale, 0.36 * strength * scale);
    if let Some(previous) = cuts.iter_mut().find(|cut| hypot(&[cut.x - x, cut.z - z]) < 0.35) {
        if previous.depth < pit.depth {
            *previous = pit;
        }
    } else if cuts.len() < DUG && cuts.iter().filter(|cut| cut.lip <= 0.).count() < HOLD {
        cuts.push(pit);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use alloc::vec;

    /// The depth from every crater there is, wherever it lies.
    fn of_all(pits: &Pits, x: f64, z: f64) -> f64 {
        let whole = Pits { all: pits.all.clone(), near: vec![u128::MAX >> (128 - pits.all.len()); ROUND * ROUND] };
        whole.dug(x, z)
    }

    #[test]
    fn the_ground_is_as_deep_as_every_crater_together_makes_it() {
        let mut seed = 9_u64;
        let mut any = |from: f64, to: f64| {
            seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
            from + (to - from) * f64::from((seed >> 32) as u32) / f64::from(u32::MAX)
        };
        let mut pits = Pits::none();
        assert_eq!(pits.dug(3., 4.), 0.);
        let mut deep = 0;
        for n in 0..200 {
            let (x, z) = (any(-500., 500.), any(-500., 500.));
            let to = (n % 5 == 0).then(|| [x + any(-300., 300.), z + any(-40., 40.)]);
            if n % 3 == 0 {
                pits.dig(x, z, 0., 1.55);
            } else {
                pits.dig_pit(Pit { x, z, radius: any(0.8, 14.), depth: any(0.3, 3.), lip: any(0.1, 0.6), to });
            }
            for _ in 0..40 {
                // By a crater, and its very edge, as well as anywhere.
                let pit = pits.all[any(0., pits.all.len() as f64 - 0.01) as usize];
                let way = any(0., core::f64::consts::TAU);
                let far = pit.radius * if any(0., 1.) < 0.5 { 1. } else { any(0., 1.4) };
                for [x, z] in [
                    [pit.x + far * libm::cos(way), pit.z + far * libm::sin(way)],
                    [libm::floor(pit.x / 16.) * 16., pit.z],
                    [any(-600., 600.), any(-600., 600.)],
                ] {
                    let depth = pits.dug(x, z);
                    assert_eq!(depth.to_bits(), of_all(&pits, x, z).to_bits(), "{x}, {z}");
                    deep += usize::from(depth != 0.);
                }
            }
        }
        assert_eq!(pits.all.len(), DUG);
        assert!(deep > 5_000, "{deep} of the places were dug");
    }
}
