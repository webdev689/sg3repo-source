//! Hands reach the first exposed edge. Feet need room on its top and a clear path there.

use super::RADIUS;
use crate::Run;
use crate::destruction::Bounds;
use crate::land::BODY;
use crate::maths::{clamp, ease, max, min};
use crate::maze::Wall;
use crate::passages;

const REACH: f64 = 1.55;
const RISE: f64 = 1.95;
// Leave both feet just inside the supporting face, clear of a taller adjoining panel.
const INSET: f64 = RADIUS + 0.01;

/// A solid with a lip to reach for. One of the opening's lies along the map. One of a mission's own ground is turned
/// about its centre, by its axis.
#[derive(Clone, Copy)]
struct Solid {
    bounds: Bounds,
    turn: Option<([f64; 2], [f64; 2])>,
}

impl Solid {
    /// A direction, in the solid's frame.
    fn along(self, [x, z]: [f64; 2]) -> [f64; 2] {
        self.turn.map_or([x, z], |(_, [cos, sin])| [x * cos - z * sin, z * cos + x * sin])
    }
    fn inward(self, [x, z]: [f64; 2]) -> [f64; 2] {
        self.turn.map_or([x, z], |([cx, cz], _)| self.along([x - cx, z - cz]))
    }
    fn outward(self, [x, z]: [f64; 2]) -> [f64; 2] {
        self.turn.map_or([x, z], |([cx, cz], [cos, sin])| [cx + x * cos + z * sin, cz + z * cos - x * sin])
    }
}

impl Run {
    pub(super) fn feet(&self) -> f64 {
        let me = self.player;
        let floor = if self.outside() {
            let above = me.motion.height - self.grade(me.x, me.z);
            -self.crater_depth(me.x, me.z) * (1. - ease(above / 0.75))
        } else {
            0.
        };
        floor + me.motion.height
    }

    /// The same headroom applies to a landing and to a jump passing through it.
    pub(super) fn flight_cap(&self, z: f64) -> f64 {
        if self.stage.outside {
            f64::INFINITY
        } else if self.profile.drill {
            2.03
        } else {
            passages::section(z).map_or(2.03, |(_, _, height)| height + 1.54)
        }
    }

    fn solids(&self) -> impl Iterator<Item = Solid> + '_ {
        let set =
            self.barriers().map(Wall::bounds).chain(self.damage.rails()).map(|bounds| Solid { bounds, turn: None });
        let me = self.player;
        set.chain(self.land.iter().flat_map(move |land| {
            // Anything a body beneath it could stand under is no lip.
            let near = land.field.around(me.x, me.z, REACH + 2. * RADIUS);
            near.filter(move |part| part.base() < me.motion.height + BODY).map(|part| {
                let (bounds, centre, axis) = part.face();
                Solid { bounds, turn: Some((centre, axis)) }
            })
        }))
    }

    /// An explicit jump uses movement first. A pilot standing still or looking ahead while moving obliquely
    /// can also reach straight ahead. Backing off an edge must never pull the pilot back onto it.
    pub(super) fn grip(&self, pressing: Option<[f64; 2]>) -> Option<[f64; 3]> {
        let yaw = self.player.yaw;
        let facing = [libm::sin(yaw), -libm::cos(yaw)];
        if let Some(direction) = pressing {
            let along = facing[0] * direction[0] + facing[1] * direction[1];
            if along < 1. - 1e-9 {
                let grip = self.lip(direction, REACH, None);
                if grip.is_some() || along < -1e-9 {
                    return grip;
                }
            }
        }
        self.lip(facing, REACH, pressing)
    }

    /// In flight, only catch a nearby lip the pilot is pressing toward.
    pub(super) fn air_grip(&self, direction: [f64; 2]) -> Option<[f64; 3]> {
        self.lip(direction, 0.79, None)
    }

    /// Clip a horizontal ray against each live footprint. A thin or high first hit still blocks the search.
    fn lip(&self, [dx, dz]: [f64; 2], reach: f64, steering: Option<[f64; 2]>) -> Option<[f64; 3]> {
        if self.profile.drill || !dx.is_finite() || !dz.is_finite() {
            return None;
        }
        let (ox, oz, feet) = (self.player.x, self.player.z, self.feet());
        let mut distance = reach;
        let mut first = None;
        for turned in self.solids() {
            let (solid, [ox, oz], [dx, dz]) = (turned.bounds, turned.inward([ox, oz]), turned.along([dx, dz]));
            if solid.high <= feet + 0.09
                || (solid.x - ox).abs() > solid.wx + distance
                || (solid.z - oz).abs() > solid.wz + distance
            {
                continue;
            }
            if let Some(hit) = solid.intercept([ox, 0., oz], [dx, 0., dz], distance)
                && (hit < distance || first.is_none_or(|other: Solid| solid.high > other.bounds.high))
            {
                distance = hit;
                first = Some(turned);
            }
        }
        // From here on in the frame of the solid whose lip it is.
        let turned = first?;
        let ([wx, wz], face) = ([ox, oz], turned.bounds);
        let ([ox, oz], [dx, dz]) = (turned.inward([ox, oz]), turned.along([dx, dz]));
        let y = face.high;
        if y - feet > RISE || face.wx < INSET || face.wz < INSET {
            return None;
        }
        let (hit_x, hit_z) = (ox + dx * distance, oz + dz * distance);
        if let Some([mx, mz]) = steering.map(|way| turned.along(way)) {
            // Check the plane the look ray entered, before the foot inset moves the target.
            // A strafe parallel to that plane can still grab, even at a seam between panels.
            let leaving = |offset: f64, extent: f64, ray: f64, movement: f64| {
                offset.abs() >= extent - 1e-9 && offset * ray < -1e-9 && offset * movement > 1e-9
            };
            if leaving(hit_x - face.x, face.wx, dx, mx) || leaving(hit_z - face.z, face.wz, dz, mz) {
                return None;
            }
        }
        let x = clamp(hit_x, face.x - face.wx + INSET, face.x + face.wx - INSET);
        let z = clamp(hit_z, face.z - face.wz + INSET, face.z + face.wz - INSET);
        let [tx, tz] = turned.outward([x, z]);
        if (x - ox) * dx + (z - oz) * dz <= 0. || !self.can_plant([tx, y, tz]) {
            return None;
        }
        // Sweep the entire body past corners. Contiguous pieces at the same height can share a seam.
        for solid in self.solids() {
            let mut other = solid.bounds;
            let [cx, cz] = turned.inward(solid.outward([other.x, other.z]));
            if other.high <= feet + 0.09
                || other.high == y
                    && (face.x - cx).abs() <= face.wx + other.wx + 1e-9
                    && (face.z - cz).abs() <= face.wz + other.wz + 1e-9
            {
                continue;
            }
            let ([ox, oz], [x, z]) = (solid.inward([wx, wz]), solid.inward([tx, tz]));
            other.wx += RADIUS;
            other.wz += RADIUS;
            if other.intercept([ox, 0., oz], [x - ox, 0., z - oz], 1.).is_some() {
                return None;
            }
        }
        // The passage edges and ceiling are linear between stops. Check each bend crossed by the pull.
        let (ox, oz, x, z) = (wx, wz, tx, tz);
        for stop in passages::RUNS.iter().flat_map(|run| run.iter()).filter(|_| self.land.is_none()) {
            if min(oz, z) < stop.z && stop.z < max(oz, z) {
                let across = ox + (x - ox) * ((stop.z - oz) / (z - oz));
                if self.bounded(across, stop.z) != (across, stop.z) || y > self.flight_cap(stop.z) {
                    return None;
                }
            }
        }
        Some([x, y, z])
    }

    /// Recheck through the last contact frame. A destroyed support or newly closed route releases the grip.
    pub(super) fn can_plant(&self, [x, y, z]: [f64; 3]) -> bool {
        y <= self.flight_cap(z)
            && self.bounded(x, z) == (x, z)
            && self.floor(x, z) <= y
            && self.support_from(x, z, y) <= y + 0.04
            && (self.surface(x, z, y) - y).abs() <= 0.04
            && [-RADIUS, RADIUS].into_iter().all(|dx| {
                [-RADIUS, RADIUS]
                    .into_iter()
                    .all(|dz| (self.surface(x + dx, z + dz, y) - y).abs() <= 0.04 && y <= self.flight_cap(z + dz))
            })
    }
}
