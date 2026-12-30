//! A flight is a thin inclined slab between two landings. Collision follows the pitch line of the
//! treads, so neither a walking foot nor a rolling grenade catches on a succession of vertical faces.
use super::{Field, GRENADE, Part};
use crate::maths::{clamp, max};

const THICKNESS: f64 = 0.16;

impl Part {
    pub(crate) fn flight(self) -> bool {
        self.stair != 0
    }

    fn pitch(self) -> f64 {
        f64::from(self.stair) * self.bounds.high / (2. * self.bounds.wz)
    }

    fn rise(self, z: f64) -> f64 {
        self.bounds.high * 0.5 + self.pitch() * clamp(z, -self.bounds.wz, self.bounds.wz)
    }

    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn section(self, x: f64, z: f64) -> [f64; 2] {
        if self.flight() {
            let top = self.base() + self.rise(self.local([x, 0., z])[2]);
            [top - THICKNESS, top]
        } else {
            [self.base(), self.top()]
        }
    }

    /// Sample the leading boot, up to one riser ahead. Otherwise the landing touches the edge
    /// of a stance before its centre has climbed the final step, particularly on compact stairs.
    pub(crate) fn support(self, x: f64, z: f64, pad: f64) -> f64 {
        if !self.flight() {
            return self.top();
        }
        let ahead = f64::from(self.stair) * crate::maths::min(pad, 0.18 / self.pitch().abs());
        self.base() + self.rise(self.local([x, 0., z])[2] + ahead)
    }

    pub(crate) fn spans_at(self, x: f64, z: f64, feet: f64, high: f64) -> bool {
        let [base, top] = self.section(x, z);
        feet < top && feet + high > base
    }

    pub(super) fn ends(self) -> ([f64; 3], [f64; 3], f64) {
        let [x, _, z] = self.centre;
        let [cos, sin] = self.axis;
        let along = self.bounds.wz * f64::from(self.stair);
        (
            [x - sin * along, self.base(), z - cos * along],
            [x + sin * along, self.top(), z + cos * along],
            2. * self.bounds.wx,
        )
    }

    /// Shearing in y makes the inclined flight an axis-aligned slab without changing the ray parameter.
    pub(super) fn hit_stair(self, [x, y, z]: [f64; 3], [dx, dy, dz]: [f64; 3], end: f64) -> Option<f64> {
        let mut slab = self.bounds;
        slab.high = THICKNESS;
        let lift = y - self.bounds.high * 0.5 - z * self.pitch() + THICKNESS;
        slab.intercept([x, lift, z], [dx, dy - self.pitch() * dz, dz], end)
    }

    pub(super) fn stair_gap(self, y: f64, z: f64) -> f64 {
        let offset = y - self.rise(z);
        max(0., max(offset, -offset - THICKNESS))
    }

    pub(super) fn stair_normal(self, y: f64, z: f64) -> [f64; 3] {
        let slope = self.pitch();
        let face = if y >= self.rise(z) - THICKNESS * 0.5 { 1. } else { -1. };
        let up = face / roots::sqrt(1. + slope * slope);
        let [cos, sin] = self.axis;
        [-slope * sin * up, up, -slope * cos * up]
    }

    pub(super) fn bounce_stair(self, at: &mut [f64; 3], speed: &mut [f64; 3], [_, y, z]: [f64; 3]) -> f64 {
        let normal = self.stair_normal(y, z);
        let depth = GRENADE - self.stair_gap(y, z) * normal[1].abs();
        if depth <= 0. {
            return 0.;
        }
        let approach = normal.iter().zip(speed.iter()).map(|(axis, velocity)| axis * velocity).sum::<f64>();
        for i in 0..3 {
            at[i] += depth * normal[i];
            if approach < 0. {
                speed[i] -= 1.48 * approach * normal[i];
            }
        }
        max(0., -approach)
    }
}

impl Field {
    /// A piston stays in the same spatial bins throughout its stroke. Only its height changes.
    pub(crate) fn move_hoist(&mut self, id: usize, y: f64) {
        if self.parts[id].centre[1] != y {
            alloc::sync::Arc::make_mut(&mut self.parts)[id].centre[1] = y;
        }
    }

    pub(crate) fn stairs(&self) -> impl Iterator<Item = ([f64; 3], [f64; 3], f64)> + '_ {
        self.flights.iter().map(|&id| self.parts[usize::from(id)]).filter(|part| part.state.hp > 0).map(Part::ends)
    }
}
