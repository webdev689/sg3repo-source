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
        slice_at(391.0, -17.0, 6.9, 1.6),
        slice_at(386.0, -17.0, 6.9, 1.6),
        slice_at(379.0, -17.0, 6.9, 1.6),
        slice_at(375.0, -16.0, 2.1, 1.6),
        slice_at(368.0, -8.0, 6.35, 0.4),
        slice_at(361.0, -8.0, 6.35, 0.4),
        slice_at(357.0, -8.0, 2.2, 0.4),
        slice_at(351.0, -4.0, 3.7, 0.4),
        slice_at(345.0, -4.0, 2.5, 0.4),
        slice_at(338.0, 2.0, 6.1, 1.35),
        slice_at(332.0, 2.0, 6.1, 1.35),
        slice_at(327.0, 4.0, 2.5, 1.35),
        slice_at(319.0, 7.0, 1.85, 0.0),
        slice_at(312.0, 4.0, 1.43, 0.0),
        slice_at(306.0, 0.0, 1.74, 0.0),
        slice_at(302.0, 0.0, 3.4, 0.0),
    ],
    &[
        slice_at(284.0, 0.0, 3.4, 0.0),
        slice_at(278.0, 0.0, 3.4, 0.0),
        slice_at(274.0, 0.0, 1.52, 0.0),
        slice_at(266.0, 9.0, 2.0, 0.0),
        slice_at(260.0, 9.0, 1.55, 0.96),
        slice_at(253.0, 12.0, 2.8, 2.08),
        slice_at(248.0, 12.0, 3.2, 2.08),
        slice_at(243.0, 12.0, 5.15, 2.08),
        slice_at(240.0, 12.0, 5.15, 2.08),
        slice_at(235.0, 12.0, 5.15, 2.08),
        slice_at(232.0, 11.0, 4.2, 2.08),
        slice_at(224.0, 3.0, 3.8, 1.08),
        slice_at(218.0, 0.0, 2.4, 0.0),
        slice_at(214.0, 0.0, 3.0, 0.0),
        slice_at(208.0, 0.0, 3.4, 0.0),
        slice_at(204.0, 0.0, 3.4, 0.0),
    ],
    &[
        slice_at(189.0, 0.0, 3.4, 0.0),
        slice_at(184.0, 0.0, 1.5, 0.0),
        slice_at(178.0, -7.0, 1.93, 0.98),
        slice_at(169.0, -7.0, 1.4, 2.42),
        slice_at(161.0, 1.0, 2.25, 2.42),
        slice_at(156.0, 5.0, 3.95, 2.42),
        slice_at(149.0, 9.0, 6.4, 2.42),
        slice_at(146.0, 9.0, 6.4, 2.42),
        slice_at(141.0, 9.0, 6.4, 2.42),
        slice_at(137.0, 9.0, 6.4, 2.42),
        slice_at(132.0, 9.0, 2.5, 2.42),
        slice_at(127.0, 9.0, 1.56, 2.42),
        slice_at(116.0, 5.0, 2.45, 0.9),
        slice_at(110.0, 5.0, 3.0, 0.0),
        slice_at(103.0, -2.0, 4.0, 0.0),
        slice_at(97.0, -6.0, 4.85, 0.0),
        slice_at(92.0, -6.0, 4.85, 0.0),
        slice_at(89.0, -6.0, 2.9, 0.0),
        slice_at(81.0, 0.0, 2.1, 0.0),
        slice_at(77.0, 0.0, 3.4, 0.0),
    ],
    &[
        slice_at(62.0, 0.0, 3.4, 0.0),
        slice_at(58.0, 0.0, 1.58, 0.0),
        slice_at(50.0, 5.0, 2.6, 1.12),
        slice_at(44.0, 5.0, 1.65, 1.12),
        slice_at(34.0, -4.0, 3.0, 1.12),
        slice_at(28.0, -4.0, 2.6, 2.06),
        slice_at(20.0, -15.0, 6.9, 3.15),
        slice_at(16.0, -15.0, 8.2, 3.15),
        slice_at(12.0, -15.0, 8.2, 3.15),
        slice_at(6.0, -15.0, 8.2, 3.15),
        slice_at(1.0, -15.0, 8.2, 3.15),
        slice_at(-6.0, -9.0, 4.4, 3.15),
        slice_at(-10.0, -9.0, 2.22, 3.15),
        slice_at(-18.0, -2.0, 3.0, 1.94),
        slice_at(-21.0, -2.0, 2.0, 1.94),
        slice_at(-27.0, 4.0, 3.6, 0.94),
        slice_at(-32.0, 4.0, 3.6, 0.14),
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
        let width = crate::bounds::half(z);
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
    speed.abs() * roots::sqrt(1. + k * k)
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
            // The torn roof's ends are stops, so a strip is open to the sky or roofed along its whole length.
            let open = torn(a.z) && torn(b.z);
            let gaps = |t: f64| {
                let fraction = (a.z - (from[2] + t * dir[2])) / (a.z - b.z);
                let dx = from[0] + dir[0] * t - (a.x + fraction * (b.x - a.x));
                let radius = a.radius + fraction * (b.radius - a.radius);
                let height = from[1] + dir[1] * t - (a.y + fraction * (b.y - a.y));
                let overhead = if open { f64::INFINITY } else { crown_at(a, b, fraction) - height };
                [radius - dx, radius + dx, height, overhead]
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
    fn in_ossuary(&self) -> bool {
        self.player.z > -6. && self.player.z < 30.
    }

    pub(crate) fn passage_airspace(&self, x: f64, y: f64, z: f64) -> bool {
        let [near, far] = TORN;
        self.step == crate::Step::Survivors
            && self.fall_at.is_some()
            && z > near + 1.
            && z < far - 1.
            && section(z).is_some_and(|(centre, radius, deck)| {
                x >= centre - radius + 1.5 && x <= centre + 0.3 && y >= deck && y > self.wall_at(x, z, 0.65)
            })
    }

    /// Keep a high-water mark. Backtracking, opening the wrist, or idling cannot
    /// spend the contact before the player is in sight of the grille.
    pub(crate) fn advance_corridor(&mut self, dt: f64) {
        use crate::Step::{Breach, Search, Survivors};
        if !matches!(self.step, Search | Breach | Survivors) || self.profile.drill {
            return;
        }
        if self.step == Search {
            self.reveal_mounts(dt);
        }
        let z = self.player.z;
        // The crane releases first. The impact belongs to the frame the load
        // reaches the deck, even if the pilot stopped or turned away.
        if let Some(start) = self.fall_at
            && self.t - dt < start + 0.74
            && self.t >= start + 0.74
        {
            self.panned("bwSlam", self.pan(-11.65, 9.));
            if self.step == Survivors
                && !self.profile.practice
                && self.land.is_none()
                && self.route.complete()
                && self.in_ossuary()
            {
                self.ossuary_contact();
            }
        }
        // Run before the high-water check so retreating also breaks pursuit.
        if self.step == Survivors && self.fall_at.is_some() && !self.in_ossuary() {
            self.host.retain(|foe| foe.shrike.is_none() || foe.hp <= 0.);
        }
        let before = self.furthest_z;
        if z >= before {
            return;
        }
        self.furthest_z = z;
        // Release a crane before the pilot reaches its footprint. The rack falls
        // on the starboard lane. The port aisle stays open on return.
        if self.step == Survivors && before > 21. && z <= 21. && self.fall_at.is_none() {
            self.fall_at = Some(self.t);
            self.panned("wireSnap", self.pan(-11.65, 9.));
        }
        // Let the recruit see the runners. They cross when the new opening is entered,
        // not while the player is still outside the opaque seal looking for a charge.
        let sightline = if self.has_rack() { crate::maze::SEAL.z } else { 303. };
        if self.step == Search && before > sightline && z <= sightline {
            self.scout_at = Some(self.t);
            self.scouts();
        }
        // Put the Flicker in position while the bend still hides the specimen aisle.
        // The warning waits until the pilot can see the glass.
        if self.step == Survivors && before > 169. && (136.0..=169.0).contains(&z) {
            self.stage_specimen();
        }
        if self.step == Survivors && before > 155. && (136.0..=155.0).contains(&z) {
            self.specimen_contact();
        }
        if self.step == Survivors && before > 84. && z <= 84. {
            // Two bends beyond the gallery, a bypassed Flicker cannot count
            // against the archive clear. Leaving it behind earns no kill or drop.
            self.host.retain(|foe| foe.flicker.is_none() || foe.hp <= 0.);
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

/// The Ossuary's torn roof, from z to z, both ends stops of its run: over it the room has no crown, only the sky.
pub const TORN: [f64; 2] = [1., 16.];

/// Whether `z` lies under the torn roof.
pub(crate) fn torn(z: f64) -> bool {
    (TORN[0]..=TORN[1]).contains(&z)
}

/// Skin of the same overhead panels as the flight deck renderer.
fn crown(radius: f64) -> f64 {
    min(4.83, 4.21 + max(0., radius - 1.3) * 0.34)
}

fn crown_at(a: Stop, b: Stop, along: f64) -> f64 {
    crown(a.radius) + along * (crown(b.radius) - crown(a.radius))
}
/// The crown's height over the deck at `z`, unbounded under the torn roof.
pub(crate) fn clearance(z: f64) -> f64 {
    if torn(z) {
        return f64::INFINITY;
    }
    span(z).map_or(4.83, |(a, b)| crown_at(a, b, (a.z - z) / (a.z - b.z)))
}

// Keep the approach under the torn roof and clear of the fallen rack on starboard.
pub(crate) fn flight_path(age: f64) -> [f64; 2] {
    [-18.1 + 2.65 * libm::sin(age * 1.35), 7. + 2.7 * libm::sin(age * 0.97)]
}
