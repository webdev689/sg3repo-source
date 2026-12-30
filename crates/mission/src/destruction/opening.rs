//! The mouth of a breach, in metres along the wall and up from its foot. The three upper
//! solids catch rounds and high throws. Nothing spans the threshold at boot height.
use crate::json::Writer;
use crate::maths::{Random, clamp, max, min, round, unit};

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Opening {
    pub(crate) seed: u32,
    pub(crate) left: f64,
    pub(crate) right: f64,
    shoulder: f64,
    high: f64,
    inner_left: f64,
    inner_right: f64,
}

impl Opening {
    // Store the position on the face, plus a local variation. Never advance combat's random stream.
    pub(crate) fn impact(offset: f64, height: f64, width: f64, tall: f64, time: f64) -> u32 {
        let along = round(unit(0.5 + offset / width) * 255.) as u32;
        let up = round(unit(height / tall) * 255.) as u32;
        let tick = round(time * 1000.) as u32;
        (tick << 16) | (up << 8) | along
    }

    pub(crate) fn cut(width: f64, tall: f64, code: u32, salt: u32, lesson: bool) -> Self {
        let seed = code.rotate_left(11) ^ salt.wrapping_mul(0x9e37_79b9);
        let mut noise = Random { state: seed };
        let offset = (f64::from(code & 255) / 255. - 0.5) * width;
        let height = f64::from((code >> 8) & 255) / 255.;
        let radius = min(width * 0.42, width * (0.265 + 0.06 * noise.draw()) + 0.12);
        // Even a bank shot against the extreme end must leave the tutorial's central path clear.
        let limit = width * 0.5 - radius - 0.24;
        let limit = if lesson { min(limit, radius - 0.96) } else { limit };
        let middle = clamp(offset * if lesson { 0.72 } else { 1. }, -limit, limit);
        let (left, right) = (middle - radius, middle + radius);
        let high = min(tall - 0.18, max(2.73, tall * (0.59 + 0.13 * height + 0.085 * noise.draw())));
        let shoulder = max(2.32, high - 0.35 - noise.draw() * 0.13 * tall);
        Self {
            seed,
            left,
            right,
            high,
            shoulder,
            inner_left: left + radius * (0.22 + noise.draw() * 0.32),
            inner_right: right - radius * (0.2 + noise.draw() * 0.3),
        }
    }

    /// Local [start, end, foot]. Both legs and the three upper pieces end at the original wall cap.
    pub(crate) fn piece(&self, index: usize, width: f64) -> [f64; 3] {
        match index {
            0 => [-width * 0.5, self.left, 0.],
            1 => [self.right, width * 0.5, 0.],
            2 => [self.left, self.inner_left, self.shoulder],
            3 => [self.inner_right, self.right, self.shoulder],
            _ => [self.inner_left, self.inner_right, self.high],
        }
    }

    pub(crate) fn write(self, out: &mut Writer<'_>) {
        out.open("opening", "{");
        out.whole("seed", self.seed);
        out.number("left", self.left);
        out.number("right", self.right);
        out.number("shoulder", self.shoulder);
        out.number("high", self.high);
        out.number("innerLeft", self.inner_left);
        out.number("innerRight", self.inner_right);
        out.close("}");
    }
}
