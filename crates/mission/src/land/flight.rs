//! What the Fletcher must clear. The squad's own survey already knows the ground and what still stands. The extra
//! grid covers the country beyond it, the peaks too high for centimetres and the parts only an aircraft can hit.
use super::{Land, Reader};
use crate::maths::max;
use alloc::sync::Arc;

const CELL: f64 = 16.;
const MARGIN: f64 = 512.;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Peaks {
    west: f64,
    north: f64,
    across: usize,
    heights: Arc<[u16]>,
}

impl Peaks {
    /// The AIR1 tag and one unsigned little-endian height in metres per cell, rounded up. Derive the exact size
    /// and origin from the survey as in flightGround.ts. A short grid or an unknown extension is invalid.
    pub(super) fn read(from: &mut Reader<'_>, [west, north, east, south]: [f64; 4]) -> Option<Self> {
        if from.bytes(4)? != b"AIR1" {
            return None;
        }
        let axis = |start: f64, end: f64| {
            let first = libm::floor(start / CELL) * CELL - MARGIN;
            (first, libm::ceil((end + MARGIN - first) / CELL) as usize)
        };
        let (west, across) = axis(west, east);
        let (north, along) = axis(north, south);
        let bytes = from.bytes(2 * across * along)?;
        let heights = bytes.chunks_exact(2).map(|pair| u16::from_le_bytes([pair[0], pair[1]])).collect();
        Some(Self { west, north, across, heights })
    }
}

impl Land {
    /// Highest obstruction under the aircraft, including closed cliffs and the surface over submerged land.
    /// Include every corner of each triangle the footprint touches, even if the centre lies outside the survey.
    pub(crate) fn flight_top(&self, x: f64, z: f64, pad: f64) -> f64 {
        let mut top = max(0., self.top(x, z, pad, f64::INFINITY));
        if x + pad >= self.west && z + pad >= self.north {
            let vertices = |at: f64, count: usize| {
                let first = libm::floor((at - pad) / self.step) as usize;
                let last = libm::ceil((at + pad) / self.step) as usize;
                first..=last.min(count - 1)
            };
            for row in vertices(z - self.north, self.along) {
                for col in vertices(x - self.west, self.across) {
                    top = max(top, self.sample(col, row));
                }
            }
        }
        if let Some(grid) = &self.peaks
            && x + pad >= grid.west
            && z + pad >= grid.north
        {
            let cells = |at: f64, count: usize| {
                let first = libm::floor((at - pad) / CELL) as usize;
                let last = libm::floor((at + pad) / CELL) as usize;
                first..=last.min(count - 1)
            };
            for row in cells(z - grid.north, grid.heights.len() / grid.across) {
                for col in cells(x - grid.west, grid.across) {
                    top = max(top, f64::from(grid.heights[row * grid.across + col]));
                }
            }
        }
        top
    }
}

#[cfg(test)]
mod tests {
    use super::Land;
    use crate::land::ground::{Ground, bytes};
    use std::vec::Vec;

    fn survey() -> Vec<u8> {
        bytes(&Ground {
            west: -19,
            north: 3,
            side: 49,
            height: &|x, z| if x == -7. && z == 12. { 220. } else { -6. },
            flags: &|_, _| 1,
            sides: &[(0., 40.), (90., 40.), (180., 40.), (270., 40.)],
            solids: &[(0, [13., 243., 28.], [0.2, 18., 0.2], 0.78)],
        })
    }

    #[test]
    fn flight_sees_a_closed_peak_an_elevated_thin_mast_and_water() {
        let land = Land::read(&survey()).expect("legacy survey");
        assert!(!land.open(-7., 12.));
        assert_eq!(land.flight_top(-1.2, 12., 5.), 220.);
        assert_eq!(land.flight_top(5., 28., 8.), 261.);
        assert_eq!(land.flight_top(5., 28., 7.), 0.);
        assert_eq!(land.flight_top(-700., 300., 12.), 0.);
    }

    #[test]
    fn flight_grid_keeps_high_and_distant_peaks_out_of_the_walking_map() {
        let mut bytes = survey();
        let before = Land::read(&bytes).expect("legacy survey");
        let tag = bytes.len();
        bytes.extend_from_slice(b"AIR1");
        // West -544, north -512. These 68 by 68 cells cover the survey plus a half-kilometre on all sides.
        for row in 0..68 {
            for col in 0..68 {
                let high: u16 = match (col, row) {
                    (35, 34) => 471,
                    (63, 33) => 783,
                    _ => 0,
                };
                bytes.extend_from_slice(&high.to_le_bytes());
            }
        }
        let land = Land::read(&bytes).expect("survey with peaks");
        assert_eq!(land.flight_top(16., 32., 1.), 471.);
        assert_eq!(land.flight_top(458., 22., 8.), 783.);
        assert_eq!(land.flight_top(458., 22., 5.), 0.);
        assert_eq!(land.height(16., 32.), before.height(16., 32.));
        assert_eq!(land.corners(), before.corners());
        assert!(!land.open(464., 22.));
        assert!(Land::read(&bytes[..bytes.len() - 1]).is_none());
        bytes.push(0);
        assert!(Land::read(&bytes).is_none());
        bytes.pop();
        bytes[tag] = 0;
        assert!(Land::read(&bytes).is_none());
    }
}
