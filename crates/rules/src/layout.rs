//! Each type's numbers as plain 64-bit floats in one fixed order: how they cross a WebAssembly door with every bit
//! intact, and what a fingerprint is taken over. `cargo xtask schema` writes these numbers out for TypeScript, so the
//! page never restates a layout by hand.

use crate::{Controls, Probe};

/// A probe's numbers: x, y, then its velocity's x and y.
pub const PROBE_FLOATS: usize = 4;
pub const PROBE_X: usize = 0;
pub const PROBE_Y: usize = 1;
pub const PROBE_VX: usize = 2;
pub const PROBE_VY: usize = 3;
/// The controls' numbers: the x axis, then the y axis.
pub const CONTROLS_FLOATS: usize = 2;
pub const CONTROLS_X: usize = 0;
pub const CONTROLS_Y: usize = 1;
/// One step's numbers through a door: a probe, then the controls that step it.
pub const STEP_FLOATS: usize = PROBE_FLOATS + CONTROLS_FLOATS;

/// Every number above, by the name TypeScript reads it by, in the order the rules door hands them over.
pub const EXPORTED: [(&str, usize); 9] = [
    ("PROBE_FLOATS", PROBE_FLOATS),
    ("PROBE_X", PROBE_X),
    ("PROBE_Y", PROBE_Y),
    ("PROBE_VX", PROBE_VX),
    ("PROBE_VY", PROBE_VY),
    ("CONTROLS_FLOATS", CONTROLS_FLOATS),
    ("CONTROLS_X", CONTROLS_X),
    ("CONTROLS_Y", CONTROLS_Y),
    ("STEP_FLOATS", STEP_FLOATS),
];

impl Probe {
    #[must_use]
    pub fn to_floats(&self) -> [f64; PROBE_FLOATS] {
        let mut floats = [0.0; PROBE_FLOATS];
        (floats[PROBE_X], floats[PROBE_Y], floats[PROBE_VX], floats[PROBE_VY]) = (self.x, self.y, self.vx, self.vy);
        floats
    }

    /// The probe the numbers hold, or `None` when one is not finite: they may come from a player's machine, and a
    /// body never takes a NaN or an infinity.
    #[must_use]
    pub fn from_floats(floats: &[f64; PROBE_FLOATS]) -> Option<Self> {
        let probe = Self { x: floats[PROBE_X], y: floats[PROBE_Y], vx: floats[PROBE_VX], vy: floats[PROBE_VY] };
        probe.is_finite().then_some(probe)
    }
}

impl Controls {
    #[must_use]
    pub fn to_floats(&self) -> [f64; CONTROLS_FLOATS] {
        let mut floats = [0.0; CONTROLS_FLOATS];
        (floats[CONTROLS_X], floats[CONTROLS_Y]) = (self.x, self.y);
        floats
    }

    /// The controls the numbers hold, as they are: the rules hold each axis to its range as they step.
    #[must_use]
    pub fn from_floats(floats: &[f64; CONTROLS_FLOATS]) -> Self {
        Self { x: floats[CONTROLS_X], y: floats[CONTROLS_Y] }
    }
}

/// A fingerprint of numbers: FNV-1a over each one's little-endian bits, in order. Two runs with the same fingerprint
/// moved through the same numbers, to the bit.
#[must_use]
pub fn fingerprint(floats: &[f64]) -> u64 {
    floats
        .iter()
        .flat_map(|number| number.to_bits().to_le_bytes())
        .fold(0xcbf2_9ce4_8422_2325, |hash, byte| (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_probe_and_its_controls_cross_as_numbers_and_back_to_the_bit() {
        let probe = Probe { x: -0.0, y: 1.0 / 3.0, vx: f64::MIN_POSITIVE, vy: -2.5e300 };
        let back = Probe::from_floats(&probe.to_floats()).unwrap();
        assert_eq!(back.to_floats().map(f64::to_bits), probe.to_floats().map(f64::to_bits));
        let controls = Controls { x: -0.75, y: f64::NAN };
        assert_eq!(
            Controls::from_floats(&controls.to_floats()).to_floats().map(f64::to_bits),
            [(-0.75_f64).to_bits(), f64::NAN.to_bits()]
        );
    }

    #[test]
    fn numbers_that_are_not_finite_make_no_probe() {
        for odd in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
            for at in 0..PROBE_FLOATS {
                let mut floats = [0.0; PROBE_FLOATS];
                floats[at] = odd;
                assert_eq!(Probe::from_floats(&floats), None, "{odd} at {at}");
            }
        }
    }

    #[test]
    fn the_fingerprint_is_fnv_1a_over_little_endian_bits() {
        assert_eq!(fingerprint(&[]), 0xcbf2_9ce4_8422_2325, "FNV-1a's offset basis");
        // FNV-1a 64 of the eight bytes 00 00 00 00 00 00 f0 3f, 1.0 in little-endian.
        assert_eq!(fingerprint(&[1.0]), 0xaab1_6932_29ba_1db8);
        assert_ne!(fingerprint(&[0.0]), fingerprint(&[-0.0]), "every bit counts, the sign of a zero too");
    }
}
