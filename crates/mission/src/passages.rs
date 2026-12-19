//! Sloped passage sections, in world coordinates. These same cross sections define the
//! walkable hull, rounds, explosives, pursuers, the wrist plan and the rendered surfaces.
use crate::maths::{max, min};

#[derive(Clone, Copy, Debug)]
pub struct Stop {
    pub z: f64,
    pub x: f64,
    pub radius: f64,
    pub y: f64,
}
const fn slice_at(z: f64, x: f64, radius: f64, y: f64) -> Stop {
    Stop { z, x, radius, y }
}
pub const RUNS: &[&[Stop]] = &[
    &[
        slice_at(426.0, 0.0, 3.4, 0.0),
        slice_at(421.0, 0.0, 1.43, 0.0),
        slice_at(413.0, 0.0, 1.43, 0.0),
        slice_at(403.0, -9.0, 1.72, 1.6),
        slice_at(397.0, -9.0, 1.4, 1.6),
        slice_at(391.0, -17.0, 1.96, 1.6),
        slice_at(386.0, -17.0, 4.15, 1.6),
        slice_at(379.0, -17.0, 4.15, 1.6),
        slice_at(375.0, -16.0, 1.38, 1.6),
        slice_at(368.0, -8.0, 1.82, 1.6),
        slice_at(361.0, -8.0, 1.38, 0.4),
        slice_at(351.0, 4.0, 2.02, 0.4),
        slice_at(345.0, 4.0, 1.32, 0.4),
        slice_at(338.0, 13.0, 2.1, 1.35),
        slice_at(332.0, 13.0, 3.2, 1.35),
        slice_at(327.0, 13.0, 1.55, 1.35),
        slice_at(319.0, 6.0, 1.63, 0.0),
        slice_at(312.0, 6.0, 1.34, 0.0),
        slice_at(306.0, 0.0, 1.74, 0.0),
        slice_at(302.0, 0.0, 3.4, 0.0),
    ],
    &[
        slice_at(284.0, 0.0, 3.4, 0.0),
        slice_at(278.0, 0.0, 3.4, 0.0),
        slice_at(274.0, 0.0, 1.52, 0.0),
        slice_at(266.0, 9.0, 2.0, 0.0),
        slice_at(260.0, 9.0, 1.55, 0.96),
        slice_at(253.0, 18.0, 2.03, 2.08),
        slice_at(248.0, 18.0, 1.56, 2.08),
        slice_at(243.0, 12.0, 2.34, 2.08),
        slice_at(240.0, 12.0, 4.0, 2.08),
        slice_at(235.0, 12.0, 4.0, 2.08),
        slice_at(232.0, 11.0, 1.58, 2.08),
        slice_at(224.0, 1.0, 2.22, 1.08),
        slice_at(218.0, -7.0, 2.23, 0.0),
        slice_at(214.0, -7.0, 1.47, 0.0),
        slice_at(208.0, 0.0, 1.86, 0.0),
        slice_at(204.0, 0.0, 3.4, 0.0),
    ],
    &[
        slice_at(189.0, 0.0, 3.4, 0.0),
        slice_at(184.0, 0.0, 1.5, 0.0),
        slice_at(178.0, -7.0, 1.93, 0.98),
        slice_at(169.0, -7.0, 1.4, 2.42),
        slice_at(161.0, 1.0, 1.91, 2.42),
        slice_at(156.0, 1.0, 1.36, 2.42),
        slice_at(149.0, 9.0, 2.13, 2.42),
        slice_at(146.0, 9.0, 3.65, 2.42),
        slice_at(141.0, 9.0, 3.65, 2.42),
        slice_at(137.0, 9.0, 1.37, 2.42),
        slice_at(132.0, 16.0, 2.22, 2.42),
        slice_at(127.0, 16.0, 1.33, 2.42),
        slice_at(116.0, 4.0, 1.94, 0.9),
        slice_at(110.0, 4.0, 1.5, 0.0),
        slice_at(103.0, -4.0, 2.16, 0.0),
        slice_at(97.0, -11.0, 3.42, 0.0),
        slice_at(92.0, -11.0, 3.42, 0.0),
        slice_at(89.0, -10.0, 1.39, 0.0),
        slice_at(81.0, 0.0, 2.1, 0.0),
        slice_at(77.0, 0.0, 3.4, 0.0),
    ],
    &[
        slice_at(62.0, 0.0, 3.4, 0.0),
        slice_at(58.0, 0.0, 1.58, 0.0),
        slice_at(50.0, 9.0, 1.95, 1.12),
        slice_at(44.0, 9.0, 1.33, 1.12),
        slice_at(34.0, -4.0, 2.17, 1.12),
        slice_at(28.0, -4.0, 1.37, 2.06),
        slice_at(20.0, -13.0, 1.95, 3.15),
        slice_at(16.0, -13.0, 1.41, 3.15),
        slice_at(12.0, -15.0, 4.56, 3.15),
        slice_at(6.0, -15.0, 4.56, 3.15),
        slice_at(1.0, -15.0, 1.44, 3.15),
        slice_at(-6.0, -6.0, 2.13, 3.15),
        slice_at(-10.0, -6.0, 1.31, 3.15),
        slice_at(-18.0, 4.0, 2.05, 1.94),
        slice_at(-21.0, 4.0, 1.34, 1.94),
        slice_at(-27.0, 11.0, 1.9, 0.94),
        slice_at(-32.0, 11.0, 1.35, 0.14),
        slice_at(-41.0, 0.0, 2.09, 0.0),
        slice_at(-45.0, 0.0, 1.62, 0.0),
        slice_at(-48.0, 0.0, 3.4, 0.0),
    ],
];
fn span(z: f64) -> Option<(Stop, Stop)> {
    for run in RUNS {
        if z > run[0].z || z < run[run.len() - 1].z {
            continue;
        }
        let end = run.partition_point(|point| point.z > z).max(1);
        return Some((run[end - 1], run[end]));
    }
    None
}
#[must_use]
pub fn section(z: f64) -> Option<(f64, f64, f64)> {
    let (a, b) = span(z)?;
    let fraction = (a.z - z) / (a.z - b.z);
    Some((a.x + fraction * (b.x - a.x), a.radius + fraction * (b.radius - a.radius), a.y + fraction * (b.y - a.y)))
}
/// Common longitudinal clearance for the player, thrown equipment and pursuers.
pub(crate) fn edges(z: f64, padding: f64) -> (f64, f64) {
    if let Some((x, radius, _)) = section(z) {
        (x - radius + padding, x + radius - padding)
    } else {
        let width = crate::tick::half(z);
        (-width, width)
    }
}

fn gradient(z: f64, side: f64) -> f64 {
    span(z).map_or(0., |(a, b)| (a.x - b.x + side * (a.radius - b.radius)) / (a.z - b.z))
}
pub(crate) fn slope(z: f64) -> f64 {
    span(z).map_or(0., |(a, b)| (a.y - b.y) / (a.z - b.z))
}
pub(crate) fn slide(ox: f64, oz: f64, x: f64, z: f64, left: f64, right: f64) -> (f64, f64) {
    if (left..=right).contains(&x) {
        return (z, x);
    }
    let edge = x.clamp(left, right);
    let k = gradient(z, if x > right { 1. } else { -1. });
    let depth = (z + k * (x - edge) / (1. + k * k)).clamp(min(oz, z) - (x - ox).abs(), max(oz, z) + (x - ox).abs());
    let (low, high) = edges(depth, 0.34);
    (depth, x.clamp(low, high))
}
/// Reflect from an oblique side in its own tangent frame.
pub(crate) fn bounce(frag: &mut crate::parts::Frag, pad: f64) -> f64 {
    let (left, right) = edges(frag.z, pad);
    if (left..=right).contains(&frag.x) {
        return 0.;
    }
    let sign = if frag.x > right { 1. } else { -1. };
    let k = gradient(frag.z, sign);
    frag.x = frag.x.clamp(left, right);
    let speed = (frag.vx - k * frag.vz) / (1. + k * k);
    if sign * speed <= 0. {
        return 0.;
    }
    frag.vx -= 1.49 * speed;
    frag.vz += 1.49 * speed * k;
    speed.abs() * libm::sqrt(1. + k * k)
}

/// Clip a 3D ray to both sides and the deck and overhead planes of every section
/// it traverses. The first negative clearance can lie *between* two valid positions.
pub(crate) fn intercept(from: [f64; 3], dir: [f64; 3], end: f64) -> Option<f64> {
    let mut hit = None;
    let mut limit = end;
    for run in RUNS {
        let stop = from[2] + limit * dir[2];
        if min(from[2], stop) > run[0].z || max(from[2], stop) < run[run.len() - 1].z {
            continue;
        }
        for strip in run.windows(2) {
            let (a, b) = (strip[0], strip[1]);
            let (lo, hi) = if dir[2].abs() < 1e-12 {
                if from[2] < b.z || from[2] > a.z {
                    continue;
                }
                (0., limit)
            } else {
                let start = (a.z - from[2]) / dir[2];
                let finish = (b.z - from[2]) / dir[2];
                (max(0., min(start, finish)), min(limit, max(start, finish)))
            };
            if hi < lo {
                continue;
            }
            let gaps = |t: f64| {
                let fraction = (a.z - (from[2] + t * dir[2])) / (a.z - b.z);
                let dx = from[0] + dir[0] * t - (a.x + fraction * (b.x - a.x));
                let radius = a.radius + fraction * (b.radius - a.radius);
                let height = from[1] + dir[1] * t - (a.y + fraction * (b.y - a.y));
                [radius - dx, radius + dx, height, crown_at(a, b, fraction) - height]
            };
            for (start, finish) in gaps(lo).into_iter().zip(gaps(hi)) {
                let time = if start < -1e-7 {
                    lo
                } else if finish < -1e-7 {
                    lo + (hi - lo) * max(0., start) / (start - finish)
                } else {
                    continue;
                };
                limit = min(limit, time);
                hit = Some(limit);
            }
        }
    }
    hit
}

impl crate::Run {
    /// Keep a high-water mark. Backtracking, opening the wrist, or idling cannot
    /// spend the contact before the player is in sight of the grille.
    pub(crate) fn advance_corridor(&mut self) {
        use crate::Step::{Breach, Search, Survivors};
        if !matches!(self.step, Search | Breach | Survivors) || self.profile.drill {
            return;
        }
        let z = self.player.z;
        let before = self.furthest_z;
        if z >= before {
            return;
        }
        self.furthest_z = z;
        if self.step == Search && before > 303. && z <= 303. {
            self.scout_at = Some(self.t);
            self.scouts();
        }
        if self.step == Survivors && before > 84. && z <= 84. {
            self.sentries();
        }
        for &(at, name, side) in &[
            (417., "hullFlex", -1.),
            (395., "looseGlass", 1.),
            (372., "blindTap", -1.),
            (345., "wireSnap", 1.),
            (319., "nestRustle", -1.),
            (265., "hatchDrag", 1.),
            (249., "looseGlass", -1.),
            (215., "hullFlex", 1.),
            (177., "wireSnap", -1.),
            (156., "blindTap", 1.),
            (129., "hatchDrag", -1.),
            (102., "nestRustle", 1.),
            (54., "hullFlex", 1.),
            (29., "blindTap", -1.),
            (-7., "looseGlass", 1.),
            (-30., "hullFlex", -1.),
        ] {
            if before > at
                && z <= at
                && let Some((x, radius, _)) = section(at)
            {
                self.panned(name, self.pan(x + side * radius, at - 1.4));
            }
        }
    }
}

/// Skin of the same overhead panels as the flight deck renderer.
fn crown(radius: f64) -> f64 {
    min(4.83, 4.21 + max(0., radius - 1.3) * 0.34)
}

fn crown_at(a: Stop, b: Stop, along: f64) -> f64 {
    crown(a.radius) + along * (crown(b.radius) - crown(a.radius))
}
pub(crate) fn clearance(z: f64) -> f64 {
    span(z).map_or(4.83, |(a, b)| crown_at(a, b, (a.z - z) / (a.z - b.z)))
}
