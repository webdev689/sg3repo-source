//! The probe: a body with a position and a velocity on a plane, pushed by a player's two control axes. It is not game
//! design. It stands in so every part of the core can be proved end to end, and is replaced when the owner sets how
//! things move. Every number it moves by is here, and each is a placeholder.

use crate::TICK_SECONDS;

/// How fast a held axis speeds the probe up, in units a second, each second. A placeholder, not game design;
/// replaced when the owner sets how things move.
pub const ACCELERATION: f64 = 10.0;
/// The share of its velocity the probe loses each second. A placeholder, not game design; replaced when the owner
/// sets how things move.
pub const DRAG: f64 = 1.0;
/// The fastest the probe goes, in units a second. A placeholder, not game design; replaced when the owner sets how
/// things move.
pub const TOP_SPEED: f64 = 5.0;
/// Below this speed, with no axis held, the probe stops dead. A placeholder, not game design; replaced when the
/// owner sets how things move.
pub const STOP_SPEED: f64 = 0.05;

/// Where the probe is and how fast it goes.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Probe {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
}

/// A player's two control axes for one tick, each from -1 to 1.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Controls {
    pub x: f64,
    pub y: f64,
}

impl Probe {
    #[must_use]
    pub fn is_finite(&self) -> bool {
        [self.x, self.y, self.vx, self.vy].iter().all(|number| number.is_finite())
    }
}

/// One axis held to its range. The controls come from a player's machine: a number past the range counts as its
/// end, and one that is no number as none, so no body ever takes a NaN or an infinity from them.
fn held(axis: f64) -> f64 {
    if axis.is_finite() { axis.clamp(-1.0, 1.0) } else { 0.0 }
}

/// A finite velocity whose square overflows, held to the top speed: scaled by its larger part first, so no number on
/// the way is infinite. Only a speed past 1e154 comes here, and every other keeps the plain sum's result to the bit.
fn top_speed_from_far(vx: f64, vy: f64) -> (f64, f64) {
    let larger = if vx.abs() > vy.abs() { vx.abs() } else { vy.abs() };
    let (x, y) = (vx / larger, vy / larger);
    let length = libm::sqrt(x * x + y * y);
    (x / length * TOP_SPEED, y / length * TOP_SPEED)
}

/// The probe one tick on, under `controls`.
#[must_use]
pub fn step(probe: &Probe, controls: &Controls) -> Probe {
    let (push_x, push_y) = (held(controls.x), held(controls.y));
    let mut vx = probe.vx + (push_x * ACCELERATION - probe.vx * DRAG) * TICK_SECONDS;
    let mut vy = probe.vy + (push_y * ACCELERATION - probe.vy * DRAG) * TICK_SECONDS;
    let speed = libm::sqrt(vx * vx + vy * vy);
    if speed.is_infinite() {
        (vx, vy) = top_speed_from_far(vx, vy);
    } else if speed > TOP_SPEED {
        (vx, vy) = (vx * TOP_SPEED / speed, vy * TOP_SPEED / speed);
    } else if speed < STOP_SPEED && push_x == 0.0 && push_y == 0.0 {
        (vx, vy) = (0.0, 0.0);
    }
    let next = Probe { x: probe.x + vx * TICK_SECONDS, y: probe.y + vy * TICK_SECONDS, vx, vy };
    debug_assert!(next.is_finite(), "a step left a number that is not finite: {next:?} from {probe:?}");
    next
}

#[cfg(test)]
mod tests {
    use super::*;

    const MOVING: Probe = Probe { x: 1.0, y: -2.0, vx: 0.5, vy: 1.5 };

    fn same_bits(a: &Probe, b: &Probe) -> bool {
        [a.x, a.y, a.vx, a.vy].map(f64::to_bits) == [b.x, b.y, b.vx, b.vy].map(f64::to_bits)
    }

    #[test]
    fn a_control_past_its_range_counts_as_its_end() {
        let past = step(&MOVING, &Controls { x: 7.0, y: -3.0 });
        assert!(same_bits(&past, &step(&MOVING, &Controls { x: 1.0, y: -1.0 })));
    }

    #[test]
    fn a_control_that_is_no_number_counts_as_none() {
        let expected = step(&MOVING, &Controls::default());
        for odd in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
            let stepped = step(&MOVING, &Controls { x: odd, y: odd });
            assert!(stepped.is_finite() && same_bits(&stepped, &expected), "{odd}");
        }
    }

    #[test]
    fn a_held_axis_never_takes_the_probe_past_its_top_speed() {
        let mut probe = Probe::default();
        for _ in 0..600 {
            probe = step(&probe, &Controls { x: 1.0, y: 1.0 });
        }
        let speed = libm::sqrt(probe.vx * probe.vx + probe.vy * probe.vy);
        assert!((speed - TOP_SPEED).abs() < 1e-12, "{speed}");
    }

    #[test]
    fn let_go_the_probe_slows_and_then_stops_dead() {
        let mut probe = Probe { vx: TOP_SPEED, ..Probe::default() };
        let mut ticks = 0;
        while probe.vx != 0.0 {
            let next = step(&probe, &Controls::default());
            assert!(next.vx < probe.vx, "it only ever slows");
            probe = next;
            ticks += 1;
        }
        assert!(ticks < 600, "it stops within ten seconds: {ticks} ticks");
        assert_eq!(step(&probe, &Controls::default()), probe, "and stays put");
    }

    #[test]
    fn a_slow_probe_with_an_axis_held_is_not_stopped() {
        let crawling = Probe { vx: STOP_SPEED / 10.0, ..Probe::default() };
        assert!(step(&crawling, &Controls { x: 0.001, y: 0.0 }).vx > 0.0);
    }
}
