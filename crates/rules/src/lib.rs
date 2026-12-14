//! What every part of the game that steps agrees on: the tick, and how a run of numbers is fingerprinted. The walker
//! and the flight step at this tick and are held to the bit by these fingerprints, natively in a test and as
//! WebAssembly in a page or a room. Without the standard library it reaches no clock, no hash map and no platform
//! maths.
#![cfg_attr(not(test), no_std)]

/// How many times a second the game steps: every step is exactly one tick long.
pub const TICK_HZ: u32 = 60;
/// One tick, in seconds.
pub const TICK_SECONDS: f64 = 1.0 / TICK_HZ as f64;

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
    fn the_fingerprint_is_fnv_1a_over_little_endian_bits() {
        assert_eq!(fingerprint(&[]), 0xcbf2_9ce4_8422_2325, "FNV-1a's offset basis");
        // FNV-1a 64 of the eight bytes 00 00 00 00 00 00 f0 3f, 1.0 in little-endian.
        assert_eq!(fingerprint(&[1.0]), 0xaab1_6932_29ba_1db8);
        assert_ne!(fingerprint(&[0.0]), fingerprint(&[-0.0]), "every bit counts, the sign of a zero too");
    }
}
