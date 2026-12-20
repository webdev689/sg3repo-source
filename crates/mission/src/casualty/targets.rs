//! Dorset's interruptible reactions. A round meets the moving joints, never the standing silhouette
//! the rifleman left behind. The table comes from the 20 Hz Deaths rig in dorset_impact.py.
use crate::maths::{angle, mix, unit};
use core::f64::consts::{FRAC_PI_4, PI};

const TABLE: &[u8] = include_bytes!("../../../../tools/stargrim/dorset-impact.tsv");
const SAMPLES: usize = 29;
const JOINTS: usize = 11;
const COUNT: usize = 4 * 8 * SAMPLES;
const SCALE: f64 = 1.85 / 60.;
type Pose = [[u8; 2]; JOINTS];
static POSES: [Pose; COUNT] = poses();

/// Read the rig's untrimmed pixel coordinates once at compile time. Rows are ordered
/// by clip, then facing, then frame. Pairs are measured from the top left.
const fn poses() -> [Pose; COUNT] {
    let mut data = [[[0; 2]; JOINTS]; COUNT];
    let mut at = 0;
    while TABLE[at] != b'\n' {
        at += 1;
    }
    at += 1;
    let mut row = 0;
    while row < COUNT {
        let mut columns = 0;
        while columns < 3 {
            if TABLE[at] == b'\t' {
                columns += 1;
            }
            at += 1;
        }
        let mut field = 0;
        while field < JOINTS * 2 {
            let mut n = 0;
            while TABLE[at] >= b'0' && TABLE[at] <= b'9' {
                n = n * 10 + (TABLE[at] - b'0');
                at += 1;
            }
            data[row][field / 2][field % 2] = n;
            field += 1;
            at += 1;
        }
        row += 1;
    }
    assert!(at == TABLE.len());
    data
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Site {
    pub zone: &'static str,
    pub side: i8,
}

impl Site {
    pub const BLAST: Self = Self { zone: "blast", side: -1 };
}

/// Frame one is the initial strike. The final settled cell has no targets.
pub(super) fn track(clip: &str, age: f64) -> Option<usize> {
    match clip {
        "reach" if age + 1e-8 < 4.65 => Some(0),
        "crawl" if age + 1e-8 < 5.55 => Some(1),
        "clutch" if age + 1e-8 < 4.45 => Some(2),
        "sky" if age + 1e-8 < 4.85 => Some(3),
        _ => None,
    }
}

pub(super) fn strike(clip: usize, age: f64, yaw: f64, facing: f64, across: f64, height: f64) -> Option<Site> {
    let view = (angle(yaw - facing) + PI) / FRAC_PI_4;
    #[allow(clippy::cast_sign_loss, clippy::cast_possible_truncation, reason = "eight billboard facings")]
    let direction = libm::floor(view + 0.5) as usize % 8;
    let sample = libm::floor(age * 20. + 1e-6) * 0.25;
    #[allow(clippy::cast_sign_loss, clippy::cast_possible_truncation, reason = "less than 112 acting frames")]
    let index = (clip * 8 + direction) * SAMPLES + sample as usize;
    let blend = sample - libm::floor(sample);
    // The same joint segments as the actor mask. Cuffs and shins remain
    // hittable even halfway between sampled joints at full extension.
    let point = |i: usize| {
        let xy = |j: usize| mix(f64::from(POSES[index][i][j]), f64::from(POSES[index + 1][i][j]), blend);
        [xy(0), xy(1)]
    };
    let x = across / SCALE + 128.;
    let y = 96. - height / SCALE;
    let mut best = None;
    let mut nearest = 1.;
    for i in 0..JOINTS {
        let (zone, radius, anchor) = match i {
            0 => ("head", 6.5, 0),
            1 => ("chest", 8.0, 1),
            2 => ("gut", 7.0, 2),
            3..=6 => ("arm", 4.0, if i % 2 == 0 { i - 1 } else { 1 }),
            _ => ("leg", 5.0, if i % 2 == 0 { i - 1 } else { 2 }),
        };
        let [ax, ay] = point(anchor);
        let [bx, by] = point(i);
        let (sx, sy) = (bx - ax, by - ay);
        let length = sx * sx + sy * sy;
        let along = if length == 0. { 0. } else { unit(((x - ax) * sx + (y - ay) * sy) / length) };
        let (dx, dy) = (x - ax - along * sx, y - ay - along * sy);
        let error = (dx * dx + dy * dy) / (radius * radius);
        if error < nearest {
            nearest = error;
            best = Some(Site { zone, side: if matches!(i, 3 | 4 | 7 | 8) { 1 } else { -1 } });
        }
    }
    best
}
