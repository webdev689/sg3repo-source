//! The reference's maths as its browser does it: JavaScript's `Math.max`, `Math.min`, `Math.round`, `Math.hypot` and
//! `| 0`, each to the bit, square roots as the machine takes them (`roots`), and the rest through `libm` alone, so a
//! run gives the same numbers natively and as WebAssembly. The helpers keep logic.js's own names and argument order.

/// `Math.max` of two: NaN if either is, and +0 over -0.
#[must_use]
pub fn max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a > b || (a == b && b.is_sign_negative()) {
        a
    } else {
        b
    }
}

/// `Math.min` of two: NaN if either is, and -0 under +0.
#[must_use]
pub fn min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a < b || (a == b && a.is_sign_negative()) {
        a
    } else {
        b
    }
}

/// Intersection of a disc and a rectangle. Each distance is the offset from the nearest
/// face along a local axis, negative inside. Tangency leaves room to slide past.
#[cfg_attr(target_arch = "wasm32", inline(never))]
pub(crate) fn disc_meets(dx: f64, dz: f64, radius: f64) -> bool {
    dx < radius && dz < radius && (dx <= 0. || dz <= 0. || dx * dx + dz * dz < radius * radius)
}

/// logic.js's `clamp(x, l, h)`: `max(l, min(x, h))`.
#[must_use]
pub fn clamp(x: f64, low: f64, high: f64) -> f64 {
    max(low, min(x, high))
}

/// logic.js's `clamp(x)`, between 0 and 1.
#[must_use]
pub fn unit(x: f64) -> f64 {
    clamp(x, 0.0, 1.0)
}

/// logic.js's `mix(a, b, t)`.
#[must_use]
pub fn mix(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

/// logic.js's `angle(x)`: an angle wrapped to a half turn either way.
#[must_use]
pub fn angle(x: f64) -> f64 {
    libm::atan2(libm::sin(x), libm::cos(x))
}

/// logic.js's `ease(x)`, smoothstep. Its `clamp(x)**2` is the square exactly, as the browser's power of two is.
#[must_use]
pub fn ease(x: f64) -> f64 {
    let held = unit(x);
    held * held * (3.0 - 2.0 * held)
}

/// `Math.hypot` as V8 computes it, for any count: each value over the largest, squared and summed with Kahan's
/// compensation, then the root times the largest. Its answer is not `libm::hypot`'s in the last bit.
// Called in so many places that a copy in each would outgrow the WebAssembly modules' budgets.
#[cfg_attr(target_arch = "wasm32", inline(never))]
#[must_use]
pub fn hypot(values: &[f64]) -> f64 {
    let mut largest = 0.0;
    let mut nan = false;
    for value in values {
        if value.is_nan() {
            nan = true;
        } else if value.abs() > largest {
            largest = value.abs();
        }
    }
    if largest == f64::INFINITY {
        return f64::INFINITY;
    }
    if nan {
        return f64::NAN;
    }
    if largest == 0.0 {
        return 0.0;
    }
    let (mut sum, mut compensation) = (0.0, 0.0);
    for value in values {
        let share = value.abs() / largest;
        let summand = share * share - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    roots::sqrt(sum) * largest
}

/// Puts the nearest first of things known by their numbers, and of two as far the lower number.
pub(crate) fn nearest_first(all: &mut [(f64, usize)]) {
    all.sort_unstable_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
}

/// `Math.round` as V8 computes it: up to the next whole number unless that is more than a half away.
#[must_use]
pub fn round(x: f64) -> f64 {
    let up = libm::ceil(x);
    if up - 0.5 <= x { up } else { up - 1.0 }
}

/// JavaScript's `x | 0`: truncated, then wrapped into 32 signed bits.
#[must_use]
pub fn int32(x: f64) -> i32 {
    if !x.is_finite() {
        return 0;
    }
    let wrapped = libm::fmod(libm::trunc(x), 4_294_967_296.0);
    let unsigned = if wrapped < 0.0 { wrapped + 4_294_967_296.0 } else { wrapped };
    // In [0, 2^32) and whole, so the conversion is exact; the cast to i32 is the wrap ToInt32 asks for.
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "a whole number under 2^32")]
    let bits = unsigned as u32;
    bits.cast_signed()
}

/// The generator the reference's tests put in place of `Math.random`: the Numerical Recipes LCG over 32 bits, each
/// draw the state over 2^32. The same seed gives the same draws as theirs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Random {
    pub state: u32,
}

impl Random {
    /// The next draw, in [0, 1).
    pub fn draw(&mut self) -> f64 {
        self.state = self.state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        f64::from(self.state) / 4_294_967_296.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn max_and_min_hold_the_sign_of_zero_and_nan_as_javascript_does() {
        assert!(max(0.0, -0.0).is_sign_positive() && max(-0.0, 0.0).is_sign_positive());
        assert!(min(0.0, -0.0).is_sign_negative() && min(-0.0, 0.0).is_sign_negative());
        assert!(max(f64::NAN, 1.0).is_nan() && min(1.0, f64::NAN).is_nan());
        assert!(clamp(-0.0, 0.0, 1.0).is_sign_positive());
    }

    #[test]
    fn hypot_is_v8s() {
        // What V8's `Math.hypot` gives: for 6.37 and 3.88, a bit over the plain root of the sum of the squares.
        assert_eq!(hypot(&[3.0, 4.0]), 5.0);
        assert_eq!(hypot(&[6.37, 3.88]), 7.458_639_286_089_656);
        assert_eq!(roots::sqrt(6.37 * 6.37 + 3.88 * 3.88), 7.458_639_286_089_655);
        assert_eq!(hypot(&[0.1, 0.2, 0.3]), 0.374_165_738_677_394_17);
        assert_eq!(hypot(&[f64::NAN, f64::INFINITY]), f64::INFINITY);
        assert!(hypot(&[f64::NAN, 1.0]).is_nan());
        assert_eq!(hypot(&[-0.0, 0.0]), 0.0);
    }

    #[test]
    fn round_and_int32_are_javascripts() {
        assert_eq!(round(2.5), 3.0);
        assert_eq!(round(-2.5), -2.0);
        assert!(round(-0.4).is_sign_negative());
        assert_eq!(int32(-7.9), -7);
        assert_eq!(int32(4_294_967_297.5), 1);
        assert_eq!(int32(2_147_483_648.0), i32::MIN);
        assert_eq!(int32(f64::NAN), 0);
    }

    #[test]
    fn the_generator_draws_as_the_tests_math_random_does() {
        let mut random = Random { state: 1847 };
        // (1664525 * 1847 + 1013904223) mod 2^32 over 2^32.
        assert_eq!(random.draw(), f64::from(4_088_281_898_u32) / 4_294_967_296.0);
    }
}
