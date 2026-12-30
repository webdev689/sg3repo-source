//! What a page is told as text, the state and the events, whose numbers need not read back to the bit: the page draws
//! them and says them. Both are told through here, so that a blast's place in an event is still its place in the state.

use super::{Sink, Text};

/// JSON text of what a page is told. A number is written to nine places, a nanometre or a nanosecond: the fewest digits
/// that read back to its bits take longer to find than all the rest of a battle's state takes to write, and to read.
#[derive(Debug, Default)]
pub struct Drawn(pub Text);

impl Sink for Drawn {
    fn raw(&mut self, text: &str) {
        self.0.raw(text);
    }

    fn key(&mut self, comma: bool, key: &str) {
        self.0.key(comma, key);
    }

    fn number(&mut self, value: f64) {
        let size = if value < 0. { -value } else { value };
        // Under this every billionth is a whole number that a double holds.
        if size.is_nan() || size >= 9e6 {
            return self.0.number(value);
        }
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "from 0 to 9e15")]
        let billionths = (size * 1e9 + 0.5) as u64;
        #[allow(clippy::cast_possible_truncation, reason = "at most nine million, and under a billion")]
        let (mut whole, mut rest) = ((billionths / 1_000_000_000) as u32, (billionths % 1_000_000_000) as u32);
        let mut digits = [0; 18];
        let mut at = digits.len();
        let mut put = |digit: u8| {
            at -= 1;
            digits[at] = digit;
        };
        if rest > 0 {
            let mut places = 9;
            while rest % 10 == 0 {
                rest /= 10;
                places -= 1;
            }
            for _ in 0..places {
                put(b'0' + (rest % 10) as u8);
                rest /= 10;
            }
            put(b'.');
        }
        loop {
            put(b'0' + (whole % 10) as u8);
            whole /= 10;
            if whole == 0 {
                break;
            }
        }
        if value < 0. && billionths > 0 {
            put(b'-');
        }
        self.0.raw(core::str::from_utf8(&digits[at..]).unwrap_or_default());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_is_told_a_number_to_nine_places() {
        for (value, told) in [
            (0., "0"),
            (-0., "0"),
            (1., "1"),
            (-12., "-12"),
            (0.1 + 0.2, "0.3"),
            (-1.25, "-1.25"),
            (1e-9, "0.000000001"),
            (-4e-10, "0"),
            (0.999_999_999_9, "1"),
            (1_234.000_5, "1234.0005"),
            (8_999_999.5, "8999999.5"),
            (4_294_967_295., "4294967295"),
            (1e21, "1000000000000000000000"),
            (f64::NAN, "null"),
            (f64::NEG_INFINITY, "null"),
        ] {
            let mut text = Drawn::default();
            text.number(value);
            assert_eq!(text.0.0, told, "{value}");
        }
        let mut bits = 7_u64;
        for _ in 0..10_000 {
            bits = bits.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
            let value = (f64::from((bits >> 32) as u32) / 1e3 - 2e6) / 7.;
            let mut text = Drawn::default();
            text.number(value);
            let read: f64 = text.0.0.parse().unwrap();
            assert!((read - value).abs() < 1e-9, "{value} was told as {read}");
        }
    }
}
