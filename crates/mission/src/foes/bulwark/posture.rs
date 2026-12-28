//! A recorder guardian is a single body in the room. Feet, weapons and moving weak points share
//! its axes. The old vault and nest still present their original sprite square to the viewer.

use super::{bulwark_point, bulwark_sites};
use crate::fire::Struck;
use crate::maths::{angle, clamp, ease, hypot, max};
use crate::ordnance::sight::{dot, meets};
use crate::parts::{Enemy, Gait};
use crate::poses::CELL;
use crate::run::Run;
use crate::tables::{BULWARK_FOOT, Kind};

const UNIT: f64 = Kind::Bulwark.size() / CELL[1];

impl Gait {
    /// Keep the angle continuous across the back seam. A turn can finish before a warning
    /// starts, never after it. A turn in place does not spend a step.
    pub(super) fn turn(&mut self, dx: f64, dz: f64, dt: f64) -> bool {
        if dx == 0. && dz == 0. {
            return true;
        }
        let offset = angle(libm::atan2(dx, dz) - self.bearing);
        let reach = dt * 4.8;
        self.bearing += clamp(offset, -reach, reach);
        offset.abs() <= reach
    }

    /// A rejected step or a dash during a swing must not advance the walking animation.
    pub(super) fn walk(&mut self, [dx, dz]: [f64; 2]) {
        self.travel = angle(libm::atan2(dx, dz) - self.bearing);
        // A full lateral step covers 36% of a forward step. The rig uses this same
        // ratio for reach so the support foot holds its position during a sidestep.
        self.stride += hypot(&[dx, dz]) / (1. - 0.64 * libm::sin(self.travel).abs());
    }

    /// Native rig units. Depth runs towards the face and the positive lateral axis is the
    /// shoulder on the right when looking at a guardian facing +Z.
    pub(in crate::foes) fn place(self, foe: &Enemy, x: f64, z: f64) -> [f64; 2] {
        let (sin, cos) = (libm::sin(self.bearing), libm::cos(self.bearing));
        [foe.x + (x * cos + z * sin) * UNIT, foe.z + (z * cos - x * sin) * UNIT]
    }
}

impl Run {
    /// Undo the rise baked into the original orthographic pixels, then place the three
    /// targets on the surface of the moving shell using the same cells as the drawing.
    pub(crate) fn organ(&self, foe: &Enemy, part: usize, site: [f64; 3], yaw: f64) -> [f64; 3] {
        let Some(gait) = foe.gait else { return bulwark_point(foe, site, yaw) };
        let (rise, depth) = if part == 2 { (4., 35.) } else { (3., 29.) };
        let [x, z] = gait.place(foe, (site[0] - 0.5) * CELL[0], depth);
        let high = site[1] - BULWARK_FOOT - (1. - ease(foe.appearance)) * 0.85;
        [x, self.soles(foe) + (high * CELL[1] + rise) * UNIT, z]
    }

    /// The first intact socket met on this ray. Its distance is in the ray's own units:
    /// a soldier's shot uses horizontal metres, while the turret uses a unit direction.
    pub(crate) fn socket_on(&self, foe: &Enemy, from: [f64; 3], ray: [f64; 3], gain: f64) -> Option<Struck> {
        let length = dot(ray, ray);
        if length < 1e-9 {
            return None;
        }
        // The shoulders sit proud of the breastplate. A ray along their shared depth
        // reaches the near one in profile, but one through the back meets solid shell first.
        let plate = self.plate(foe, foe.gait?, from, ray, [72., 23.]);
        let mut first: Option<Struck> = None;
        for (part, site) in bulwark_sites(foe, self.t).into_iter().enumerate() {
            if foe.mask & (1 << part) != 0 {
                continue;
            }
            let point = self.organ(foe, part, site, 0.);
            let delta: [f64; 3] = core::array::from_fn(|i| point[i] - from[i]);
            let along = dot(ray, delta) / length;
            let miss: [f64; 3] = core::array::from_fn(|i| delta[i] - ray[i] * along);
            let radius = site[2] * foe.size() * gain;
            let inside = radius * radius - dot(miss, miss);
            if inside <= 0. || along < 0. {
                continue;
            }
            let dist = max(1e-6, along - roots::sqrt(inside / length));
            if plate.is_some_and(|at| at <= dist)
                || first.is_some_and(|hit| hit.dist <= dist)
                || self.land.as_deref().is_some_and(|land| !land.sees(&self.damage, from, point))
            {
                continue;
            }
            first = Some(Struck { dist, part: Some(part), shield: part == 2 && foe.mask & 3 != 3, point: Some(point) });
        }
        first
    }

    /// The observer can stand closer to a shoulder than the centre of the body. Test sockets
    /// before rejecting a centre behind the eye. Otherwise stop an armour hit on the narrower
    /// flank or broader chest using the same heading, including when the guardian turns away.
    pub(crate) fn guard_target(&self, foe: &Enemy, gait: Gait) -> Option<Struck> {
        let me = self.player;
        let from = [me.x, me.y, me.z];
        let ray = [libm::sin(me.yaw), libm::tan(me.pitch), -libm::cos(me.yaw)];
        self.guard_line(foe, gait, from, ray, if self.options.assist { 1.68 } else { 1.11 })
    }

    pub(crate) fn guard_line(
        &self,
        foe: &Enemy,
        gait: Gait,
        from: [f64; 3],
        ray: [f64; 3],
        gain: f64,
    ) -> Option<Struck> {
        if let Some(hit) = self.socket_on(foe, from, ray, gain) {
            return Some(hit);
        }
        let dist = self.plate(foe, gait, from, ray, [84., 41.])?;
        Some(Struck { dist: max(1e-6, dist), part: None, shield: true, point: None })
    }

    /// Ray entry into an elliptical cylinder in the body's own axes. Use the solid
    /// torso for occlusion, and the larger silhouette for incidental armour strikes.
    fn plate(&self, foe: &Enemy, gait: Gait, from: [f64; 3], ray: [f64; 3], [width, depth]: [f64; 2]) -> Option<f64> {
        let (sin, cos) = (libm::sin(gait.bearing), libm::cos(gait.bearing));
        let local =
            |[x, y, z]: [f64; 3]| [(x * cos - z * sin) / (width * UNIT), y, (z * cos + x * sin) / (depth * UNIT)];
        let low = self.soles(foe);
        let high = 145. * UNIT * (1. - (1. - ease(foe.appearance)) * 0.85);
        if ray[1].abs() <= 1e-6 && !(low..=low + high).contains(&from[1]) {
            return None;
        }
        meets(local([from[0] - foe.x, from[1], from[2] - foe.z]), local(ray), [0., low, 0.], 1., high, f64::INFINITY)
    }
}
