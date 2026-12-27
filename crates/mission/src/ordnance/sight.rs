//! What a straight line from the sky or from a gun meets first on a mission's ground: a standing solid or the soil.

use crate::maths::{hypot, max, min};
use crate::run::Run;

/// The first thing a line met.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Met {
    pub far: f64,
    pub at: [f64; 3],
    /// The solid's number, or nothing for the soil.
    pub solid: Option<usize>,
}

pub(crate) fn along([x, y, z]: [f64; 3], [dx, dy, dz]: [f64; 3], far: f64) -> [f64; 3] {
    [x + dx * far, y + dy * far, z + dz * far]
}
pub(crate) fn unit_of(way: [f64; 3]) -> [f64; 3] {
    let long = max(1e-9, hypot(&way));
    way.map(|part| part / long)
}
pub(crate) fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

impl Run {
    /// The ground with its craters, where nothing stands on it: a bridge's deck where there is one.
    pub(crate) fn soil(&self, x: f64, z: f64) -> f64 {
        let ground = self.grade(x, z);
        ground - self.ground_dig(x, z, ground)
    }

    /// The highest thing at a point that begins below `head` metres over the ground: a roof, a crate or the soil.
    pub(crate) fn floor_under(&self, x: f64, z: f64, head: f64) -> f64 {
        let soil = self.soil(x, z);
        self.land.as_ref().map_or(soil, |land| max(soil, land.top(x, z, 0.02, soil + head)))
    }

    /// What a line meets within `limit` metres. `way` is one metre long.
    pub(crate) fn met(&self, from: [f64; 3], way: [f64; 3], limit: f64) -> Option<Met> {
        let land = self.land.as_ref()?;
        let solid = land.field.nearest(from, way, limit);
        let near = solid.map_or(limit, |(_, far)| far);
        let soil = self.land_reach(land, from, way, near);
        if soil < near {
            return Some(Met { far: soil, at: along(from, way, soil), solid: None });
        }
        solid.map(|(id, far)| Met { far, at: along(from, way, far), solid: Some(id) })
    }

    /// Which way the surface a line met faces.
    pub(crate) fn facing_of(&self, met: &Met) -> [f64; 3] {
        let Some(land) = &self.land else { return [0., 1., 0.] };
        if let Some(id) = met.solid {
            return land.field.facing(id, met.at);
        }
        let [x, _, z] = met.at;
        let rise = |dx: f64, dz: f64| self.soil(x + dx, z + dz);
        let east = (rise(0.2, 0.) - rise(-0.2, 0.)) / 0.4;
        let south = (rise(0., 0.2) - rise(0., -0.2)) / 0.4;
        unit_of([-east, 1., -south])
    }

    /// What it is made of, as the page draws and sounds a hit on it.
    pub(crate) fn stuff_of(&self, met: &Met) -> &'static str {
        let Some(land) = &self.land else { return "soil" };
        match met.solid {
            Some(id) => land.field.stuff(id),
            None if land.digs(met.at[0], met.at[2]) => "soil",
            None => "paved",
        }
    }
}

/// How far along its step a round meets an upright body, or nothing.
pub(crate) fn meets(from: [f64; 3], way: [f64; 3], foot: [f64; 3], wide: f64, high: f64, step: f64) -> Option<f64> {
    let (dx, dz) = (from[0] - foot[0], from[2] - foot[2]);
    let flat = way[0] * way[0] + way[2] * way[2];
    let on = dx * way[0] + dz * way[2];
    let inside = on * on - flat * (dx * dx + dz * dz - wide * wide);
    if inside < 0. || flat < 1e-9 {
        return None;
    }
    let half = roots::sqrt(inside);
    let (mut near, mut far) = (max(0., (-on - half) / flat), min(step, (-on + half) / flat));
    if way[1].abs() > 1e-6 {
        let (low, top) = ((foot[1] - from[1]) / way[1], (foot[1] + high - from[1]) / way[1]);
        near = max(near, min(low, top));
        far = min(far, max(low, top));
    }
    (near <= far).then_some(near)
}
