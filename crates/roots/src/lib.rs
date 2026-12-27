//! The square root as the machine takes it, for the crates that step. IEEE 754 has every machine round it the same, so
//! it needs no software of its own, which costs many times as much. Only the standard library reaches the machine's,
//! and the crates that step are built without that, so the one function stands in a crate by itself.

/// The square root of a number. What has none is always the same NaN: a machine's own may differ in its sign.
#[inline]
#[must_use]
pub fn sqrt(x: f64) -> f64 {
    if x.is_nan() || x < 0. { f64::NAN } else { x.sqrt() }
}

#[cfg(test)]
mod tests {
    use super::sqrt;

    #[test]
    #[expect(clippy::disallowed_methods, reason = "the software's root is what it is held against")]
    fn it_is_the_software_root_to_the_bit() {
        let mut bits = 0x9e37_79b9_7f4a_7c15_u64;
        for _ in 0..1_000_000 {
            bits ^= bits << 13;
            bits ^= bits >> 7;
            bits ^= bits << 17;
            // Any number at all, and one from 1 to 4, the whole of what rounding depends on.
            let near = f64::from_bits(bits >> 12 | 0x3ff << 52) * if bits & 1 == 0 { 1. } else { 2. };
            for x in [f64::from_bits(bits & !(1 << 63)), near].into_iter().filter(|x| !x.is_nan()) {
                assert_eq!(sqrt(x).to_bits(), libm::sqrt(x).to_bits(), "{x:e}");
            }
        }
        for x in [0., -0., 5e-324, f64::MIN_POSITIVE, f64::MIN_POSITIVE - 5e-324, f64::MAX, f64::INFINITY] {
            assert_eq!(sqrt(x).to_bits(), libm::sqrt(x).to_bits(), "{x:e}");
        }
    }

    #[test]
    fn what_has_no_root_is_always_the_same_nan() {
        for x in [-5e-324, -1., f64::MIN, f64::NEG_INFINITY, f64::NAN, -f64::NAN, f64::from_bits(0x7ff0_0000_0000_0001)]
        {
            assert_eq!(sqrt(x).to_bits(), f64::NAN.to_bits(), "{x:e}");
        }
    }
}
