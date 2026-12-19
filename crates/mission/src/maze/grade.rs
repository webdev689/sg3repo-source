//! Cross sections of the buckled deck. A bank spans a bay from bulkhead to bulkhead.
//! The six faces are shared by movement, grenade normals, visibility and the renderer.

use crate::json::Writer;

#[derive(Clone, Copy)]
struct Face {
    x0: f64,
    x1: f64,
    y0: f64,
    y1: f64,
}

impl Face {
    fn slope(self) -> f64 {
        (self.y1 - self.y0) / (self.x1 - self.x0)
    }

    fn height(self, x: f64) -> f64 {
        self.y0 + (x - self.x0) * self.slope()
    }
}

struct Bank {
    z0: f64,
    z1: f64,
    rise: f64,
    east: f64,
}

const TOE: f64 = 10.8;
const OUTER: f64 = 19.;
const BANKS: &[Bank] =
    &[Bank { z0: 189.06, z1: 203.94, rise: 1.15, east: 0.38 }, Bank { z0: 62.06, z1: 76.94, rise: 1.35, east: 1.35 }];

impl Bank {
    fn faces(&self) -> [Face; 6] {
        let rise = self.rise;
        [
            Face { x0: -OUTER, x1: -15.6, y0: 0., y1: rise },
            Face { x0: -15.6, x1: -14.2, y0: rise, y1: rise },
            Face { x0: -14.2, x1: -TOE, y0: rise, y1: 0. },
            Face { x0: TOE, x1: 14.2, y0: 0., y1: self.east },
            Face { x0: 14.2, x1: 15.6, y0: self.east, y1: self.east },
            Face { x0: 15.6, x1: OUTER, y0: self.east, y1: 0. },
        ]
    }
}

/// Base elevation and signed rise per metre toward increasing x. Only bulkheads separate
/// different profiles, so no horizontal step can toggle between two floor heights.
pub(crate) fn incline(x: f64, z: f64) -> (f64, f64) {
    if let Some((_, _, height)) = crate::passages::section(z) {
        return (height, 0.);
    }
    if x.abs() > TOE && x.abs() < OUTER {
        for bank in BANKS {
            if (bank.z0..=bank.z1).contains(&z) {
                for face in bank.faces() {
                    if (face.x0..=face.x1).contains(&x) {
                        return (face.height(x), face.slope());
                    }
                }
            }
        }
    }
    (0., 0.)
}

/// Elevation of the continuous wreck floor, excluding individual walls, sills and cover.
#[must_use]
pub fn deck(x: f64, z: f64) -> f64 {
    incline(x, z).0
}

/// A height difference is linear along a ray within one face. Solve for zero on each
/// descending crossing, including paths that clear both ends but strike the ridge.
pub(super) fn intercept(from: [f64; 3], dir: [f64; 3], end: f64) -> Option<f64> {
    let mut nearest = None;
    let mut limit = end;
    for bank in BANKS {
        let z_end = from[2] + dir[2] * limit;
        if from[1] > bank.rise && from[1] + dir[1] * limit > bank.rise
            || from[2] > bank.z1 && z_end > bank.z1
            || from[2] < bank.z0 && z_end < bank.z0
        {
            continue;
        }
        for face in bank.faces() {
            let rate = dir[1] - dir[0] * face.slope();
            if rate >= -1e-9 {
                continue;
            }
            let t = (face.height(from[0]) - from[1]) / rate;
            if (0.001..=limit).contains(&t)
                && (face.x0..=face.x1).contains(&(from[0] + dir[0] * t))
                && (bank.z0..=bank.z1).contains(&(from[2] + dir[2] * t))
            {
                nearest = Some(t);
                limit = t;
            }
        }
    }
    nearest
}

pub(super) fn write(out: &mut Writer<'_>, wreck: bool) {
    out.open("ramps", "[");
    if wreck {
        for bank in BANKS {
            for face in bank.faces() {
                out.open("", "{");
                out.number("x0", face.x0);
                out.number("x1", face.x1);
                out.number("z0", bank.z0);
                out.number("z1", bank.z1);
                out.number("y0", face.y0);
                out.number("y1", face.y1);
                out.close("}");
            }
        }
    }
    out.close("]");
}
